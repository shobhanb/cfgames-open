import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppComponent } from './app.component';

describe('AppComponent', () => {
  let component: AppComponent;
  let fixture: ComponentFixture<AppComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(AppComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the current page and toasts', () => {
    expect(fixture.nativeElement.querySelector('ion-router-outlet')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-toast')).toBeTruthy();
  });
});
