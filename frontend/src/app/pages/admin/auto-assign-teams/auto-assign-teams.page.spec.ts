import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { apiAthleteDetail } from 'src/app/api/models';
import { AlertService } from 'src/app/services/alert.service';
import { ToastService } from 'src/app/services/toast.service';
import { fakeAthlete } from 'src/app/testing/fake-heats-api';
import { AutoAssignTeamsPage } from './auto-assign-teams.page';

const INDEPENDENT = 'Independent';

function athlete(
  id: number,
  name: string,
  team: string,
  overrides: Partial<apiAthleteDetail> = {}
): apiAthleteDetail {
  return fakeAthlete(id, name, { team_name: team, ...overrides });
}

describe('AutoAssignTeamsPage', () => {
  let component: AutoAssignTeamsPage;
  let fixture: ComponentFixture<AutoAssignTeamsPage>;
  let http: HttpTestingController;
  let toast: ToastService;
  let alert: AlertService;

  const defaultAthletes = [
    athlete(1, 'Asha', INDEPENDENT),
    athlete(2, 'Ravi', INDEPENDENT),
    athlete(3, 'Meera', 'Red'),
  ];

  beforeEach(() => {
    fixture = TestBed.createComponent(AutoAssignTeamsPage);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    toast = TestBed.inject(ToastService);
    alert = TestBed.inject(AlertService);
    spyOn(toast, 'showToast');
    spyOn(alert, 'showConfirm').and.resolveTo(true);
    fixture.detectChanges();
  });

  afterEach(() => {
    flushAthleteLoads(defaultAthletes);
    http.verify();
  });

  it('should create', () => {
    flushAthleteLoads(defaultAthletes);
    expect(component).toBeTruthy();
  });

  it('says there are no other teams when only one team exists', async () => {
    const onlyIndependent = [
      athlete(1, 'Asha', INDEPENDENT),
      athlete(2, 'Ravi', INDEPENDENT),
    ];
    flushAthleteLoads(onlyIndependent);
    await fixture.whenStable();
    fixture.detectChanges();
    selectFrom(INDEPENDENT);
    fixture.detectChanges();

    expect(pageText()).toContain(
      'There are no other teams yet. Add new team names below.'
    );
    expect(pageText()).not.toContain(
      'You need at least two teams to perform auto assignment.'
    );
    expect(pageText()).not.toContain('manual assign teams');
    expect(fixture.nativeElement.querySelectorAll('ion-select').length).toBe(1);
  });

  it('adds, trims, refuses and removes names', () => {
    flushAthleteLoads(defaultAthletes);
    fixture.detectChanges();
    selectFrom(INDEPENDENT);

    component.newTeamDraft.set('  Blue   Team ');
    component.addNewTeam();
    fixture.detectChanges();
    expect(component.newTeams()).toEqual(['Blue Team']);
    expect(pageText()).toContain('Blue Team');
    expect(pageText()).toContain('New');

    component.newTeamDraft.set('  Blue Team');
    component.addNewTeam();
    fixture.detectChanges();
    expect(component.newTeams()).toEqual(['Blue Team']);
    expect(component.nameProblem()).toContain('would look the same');
    expect(component.newTeamDraft()).toBe('  Blue Team');
    expect(pageText()).toContain('would look the same');

    component.removeNewTeam('Blue Team');
    fixture.detectChanges();
    expect(component.newTeams()).toEqual([]);
  });

  it('keeps a comma inside a new team name', () => {
    flushAthleteLoads(defaultAthletes);
    fixture.detectChanges();
    selectFrom(INDEPENDENT);

    component.newTeamDraft.set('Peg, Legs and Co');
    component.addNewTeam();
    expect(component.newTeams()).toEqual(['Peg, Legs and Co']);
  });

  it('never offers the source team as a target', () => {
    flushAthleteLoads(defaultAthletes);
    fixture.detectChanges();
    selectFrom(INDEPENDENT);
    fixture.detectChanges();

    const options = Array.from(
      fixture.nativeElement.querySelectorAll('ion-select-option') as NodeListOf<HTMLElement>
    ).map((option) => option.textContent?.trim());
    expect(options).toContain('Red');
    expect(
      fixture.nativeElement.querySelectorAll('ion-select')[1].textContent
    ).not.toContain(INDEPENDENT);
    expect(component.toTeamsList()).not.toContain(INDEPENDENT);
  });

  it('posts the chosen existing and new teams', async () => {
    flushAthleteLoads(defaultAthletes);
    fixture.detectChanges();
    selectFrom(INDEPENDENT);
    component.handleToTeamChange({
      detail: { value: ['Red'] },
    } as CustomEvent);
    component.newTeamDraft.set('Blue');
    component.addNewTeam();

    const assign = component.handleAutoAssign();
    await assign;
    const post = http.expectOne((req) =>
      req.url.includes('/athlete/team/random_assign')
    );
    expect(post.request.body).toEqual({
      affiliate_id: 31316,
      year: 2026,
      assign_from_team_name: INDEPENDENT,
      assign_to_team_names: ['Red', 'Blue'],
    });
    post.flush([{ name: 'Asha', team_name: 'Red' }]);
    flushAthleteLoads([
      athlete(1, 'Asha', 'Red'),
      athlete(2, 'Ravi', 'Blue'),
      athlete(3, 'Meera', 'Red'),
    ]);
    await fixture.whenStable();
  });

  it('posts nothing when the confirm is cancelled', async () => {
    flushAthleteLoads(defaultAthletes);
    fixture.detectChanges();
    selectFrom(INDEPENDENT);
    component.newTeamDraft.set('Blue');
    component.addNewTeam();
    (alert.showConfirm as jasmine.Spy).and.resolveTo(false);

    await component.handleAutoAssign();
    http.expectNone((req) => req.url.includes('/athlete/team/random_assign'));
    expect(component.assigning()).toBeFalse();
  });

  it('posts once when assign is pressed twice', async () => {
    flushAthleteLoads(defaultAthletes);
    fixture.detectChanges();
    selectFrom(INDEPENDENT);
    component.newTeamDraft.set('Blue');
    component.addNewTeam();

    let resolveConfirm: (value: boolean) => void = () => undefined;
    (alert.showConfirm as jasmine.Spy).and.returnValue(
      new Promise<boolean>((resolve) => {
        resolveConfirm = resolve;
      })
    );

    const first = component.handleAutoAssign();
    const second = component.handleAutoAssign();
    resolveConfirm(true);
    await Promise.all([first, second]);

    const posts = http.match((req) =>
      req.url.includes('/athlete/team/random_assign')
    );
    expect(posts.length).toBe(1);
    posts[0].flush([{ name: 'Asha', team_name: 'Blue' }]);
    flushAthleteLoads([
      athlete(1, 'Asha', 'Blue'),
      athlete(2, 'Ravi', 'Blue'),
      athlete(3, 'Meera', 'Red'),
    ]);
    await fixture.whenStable();
  });

  it('shows totals, including a new team that was not created', async () => {
    flushAthleteLoads(defaultAthletes);
    fixture.detectChanges();
    selectFrom(INDEPENDENT);
    component.newTeamDraft.set('Blue');
    component.addNewTeam();
    component.newTeamDraft.set('Green');
    component.addNewTeam();

    await component.handleAutoAssign();
    const post = http.expectOne((req) =>
      req.url.includes('/athlete/team/random_assign')
    );
    post.flush([
      { name: 'Asha', team_name: 'Blue' },
      { name: 'Ravi', team_name: 'Blue' },
    ]);
    flushAthleteLoads([
      athlete(1, 'Asha', 'Blue'),
      athlete(2, 'Ravi', 'Blue'),
      athlete(3, 'Meera', 'Red'),
    ]);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.assignmentTotals()).toEqual([
      { team: 'Blue', count: 2 },
      { team: 'Green', count: 0 },
    ]);
    expect(component.openResultsModal()).toBeTrue();
    expect(component.resultNewTeams()).toContain('Green');
    expect(component.selectedToTeams()).toEqual([]);
    expect(component.newTeams()).toEqual([]);
    expect(
      component
        .assignmentTotals()
        .filter(
          (row) =>
            row.count === 0 && component.resultNewTeams().includes(row.team)
        )
        .map((row) => row.team)
    ).toEqual(['Green']);
  });

  it('shows a server error message', async () => {
    spyOn(console, 'error');
    flushAthleteLoads(defaultAthletes);
    fixture.detectChanges();
    selectFrom(INDEPENDENT);
    component.newTeamDraft.set('Blue');
    component.addNewTeam();

    await component.handleAutoAssign();
    const post = http.expectOne((req) =>
      req.url.includes('/athlete/team/random_assign')
    );
    post.flush(
      { detail: 'Choose that team instead.' },
      { status: 409, statusText: 'Conflict' }
    );
    await fixture.whenStable();

    expect(toast.showToast).toHaveBeenCalledWith(
      'Failed to auto-assign athletes: Choose that team instead.',
      'danger'
    );
  });

  function selectFrom(team: string) {
    component.handleFromTeamChange({ detail: { value: team } } as CustomEvent);
  }

  function pageText(): string {
    return fixture.nativeElement.textContent ?? '';
  }

  function flushAthleteLoads(athletes: apiAthleteDetail[]) {
    const pending = http.match((req) =>
      req.url.includes('/athlete/detail/all')
    );
    for (const req of pending) {
      req.flush(athletes);
    }
  }
});
