import { signal, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ModalController } from '@ionic/angular';
import { AttendanceModalComponent } from '../pages/admin/attendance/attendance-modal/attendance-modal.component';
import { EditBlogModalComponent } from '../pages/admin/blog/edit-blog-modal/edit-blog-modal.component';
import { EditAthleteComponent } from '../pages/admin/edit-teams/edit-athlete/edit-athlete.component';
import { EditHeatConfigModalComponent } from '../pages/admin/heats/edit-heat-config-modal/edit-heat-config-modal.component';
import { AthletePrefsModalComponent } from '../pages/admin/manage-heats/athlete-prefs-modal/athlete-prefs-modal.component';
import { JudgeSummaryModalComponent } from '../pages/admin/manage-heats/judge-summary-modal/judge-summary-modal.component';
import { UnassignedAthletesModalComponent } from '../pages/admin/manage-heats/unassigned-athletes-modal/unassigned-athletes-modal.component';
import { PreferredAthleteFormModalComponent } from '../pages/admin/preferred-athletes/preferred-athlete-form-modal/preferred-athlete-form-modal.component';
import { AthleteNameModalService } from '../services/athlete-name-modal.service';
import { fakeAthlete } from '../testing/fake-heats-api';

/**
 * With useSetInputAPI, Ionic sets each of componentProps with setInput. A name that is not an
 * input leaves the modal empty with only a console error, which the compiler cannot catch. So
 * every modal that is given data is opened here for real.
 */
describe('Modals receive their data', () => {
  let modals: ModalController;

  beforeEach(() => {
    modals = TestBed.inject(ModalController);
  });

  afterEach(() => {
    // Not dismiss(): that would wait forever for a modal that failed to open.
    document.querySelectorAll('ion-modal').forEach((modal) => modal.remove());
  });

  /** What the open modal shows, including the values of its form fields. */
  function contentOf(modal: HTMLElement): string {
    const fields = Array.from(
      modal.querySelectorAll<HTMLIonInputElement>('ion-input, ion-select'),
    ).map((field) => field.value);
    return [modal.textContent, ...fields].join(' ').replace(/\s+/g, ' ');
  }

  async function open(
    component: Type<unknown>,
    componentProps: Record<string, unknown>,
  ): Promise<string> {
    const errors = spyOn(console, 'error');
    const modal = await modals.create({ component, componentProps });
    await modal.present();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(errors).not.toHaveBeenCalled();
    return contentOf(modal);
  }

  it('judge summary', async () => {
    const content = await open(JudgeSummaryModalComponent, {
      shortName: 'Fri PM',
      judgeSummary: [{ judgeName: 'Ravi', count: 2 }],
      allJudgeNames: ['Asha', 'Ravi'],
    });

    expect(content).toContain('Judge Assignments - Fri PM');
    expect(content).toMatch(/Ravi 2 assignments .*Asha 0 assignments/);
  });

  it('unassigned athletes', async () => {
    const content = await open(UnassignedAthletesModalComponent, {
      unassignedAthletes: [
        { name: 'Asha', preferences: 'Fri PM, Sat AM' },
        { name: 'Ravi', preferences: 'No preferences' },
      ],
    });

    expect(content).toMatch(/Fri PM.*Asha.*No preferences.*Ravi/);
  });

  it('athlete preferences', async () => {
    const content = await open(AthletePrefsModalComponent, {
      athletePrefs: [
        {
          athleteName: 'Asha',
          preferences: ['Fri PM', 'Sat AM'],
          firstPreference: 'Fri PM',
        },
      ],
      summary: [{ heat: 'Fri PM', count: 1 }],
    });

    expect(content).toContain('Asha');
    expect(content).toContain('Fri PM, Sat AM');
  });

  it('heat configuration', async () => {
    const content = await open(EditHeatConfigModalComponent, {
      config: {
        id: '1',
        affiliate_id: 31316,
        short_name: 'Sat AM',
        start_time: '06:00',
        end_time: '10:00:00',
        interval: 25,
        max_athletes: 9,
      },
    });

    expect(content).toContain('Sat AM 06:00 10:00 25 9');
  });

  it('attendance', async () => {
    const content = await open(AttendanceModalComponent, {
      event: { year: 2026, ordinal: 1, event: '26.1' },
    });

    expect(content).toContain('26.1 Attendance');
  });

  it('blog post', async () => {
    const content = await open(EditBlogModalComponent, {
      blog: {
        id: '1',
        affiliate_id: 31316,
        year: 2026,
        title: 'Heats are out',
        subtitle: null,
        content: 'See you on Friday',
        image_link: null,
        action_link: null,
        action_text: null,
        created_at: '2026-02-20T10:00:00',
      },
    });

    expect(content).toContain('Edit Blog Post');
    expect(content).toContain('Heats are out');
  });

  it('new blog post', async () => {
    const content = await open(EditBlogModalComponent, { blog: null });

    expect(content).toContain('Create Blog Post');
  });

  it('team and role of an athlete', async () => {
    const content = await open(EditAthleteComponent, {
      athlete: fakeAthlete(1, 'Asha Rao', { team_name: 'Red Rhinos' }),
    });

    expect(content).toContain('Edit Asha Rao');
    expect(content).toContain('Red Rhinos');
  });

  it('preferred athlete', async () => {
    const content = await open(PreferredAthleteFormModalComponent, {
      athlete: {
        id: '1',
        affiliate_id: 31316,
        crossfit_id: 1,
        name: 'Asha Rao',
        start_time: 'Sat 6:30AM',
      },
    });

    expect(content).toContain('Edit Preferred Athlete');
    expect(content).toContain('Asha Rao Sat 6:30AM');
  });

  it('name picker, including names that load after it opens', async () => {
    const names = signal<string[]>([]);
    const choice =
      TestBed.inject(AthleteNameModalService).openAthleteSelectModal(names);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const modal = document.querySelector('ion-modal')!;
    expect(modal.querySelector('ion-list')).toBeTruthy();
    expect(modal.querySelectorAll('ion-item').length).toBe(0);

    names.set(['Asha Rao', 'Ravi Kumar']);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const [, ravi] = Array.from(modal.querySelectorAll('ion-item'));
    ravi.click();

    expect(await choice).toBe('Ravi Kumar');
  });
});
