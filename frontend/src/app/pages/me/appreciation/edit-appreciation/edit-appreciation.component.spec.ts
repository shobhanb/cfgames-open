import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EditAppreciationComponent } from './edit-appreciation.component';

describe('EditAppreciationComponent', () => {
  let component: EditAppreciationComponent;
  let fixture: ComponentFixture<EditAppreciationComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(EditAppreciationComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('year', 2026);
    fixture.componentRef.setInput('ordinal', 1);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
