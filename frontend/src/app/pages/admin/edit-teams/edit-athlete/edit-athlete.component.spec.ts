import { ComponentFixture, TestBed } from '@angular/core/testing';
import { fakeAthlete } from 'src/app/testing/fake-heats-api';

import { EditAthleteComponent } from './edit-athlete.component';

describe('EditAthleteComponent', () => {
  let component: EditAthleteComponent;
  let fixture: ComponentFixture<EditAthleteComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(EditAthleteComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('athlete', fakeAthlete(1, 'Asha Rao'));
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
