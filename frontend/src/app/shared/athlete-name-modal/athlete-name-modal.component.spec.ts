import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AthleteNameModalComponent } from './athlete-name-modal.component';

describe('AthleteNameModalComponent', () => {
  let component: AthleteNameModalComponent;
  let fixture: ComponentFixture<AthleteNameModalComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(AthleteNameModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('athleteNames', signal(['Asha Rao']));
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
