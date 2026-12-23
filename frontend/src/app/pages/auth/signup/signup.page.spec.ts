import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideSignedOutAuth } from 'src/app/testing/signed-out-auth';
import { SignupPage } from './signup.page';

describe('SignupPage', () => {
  let component: SignupPage;
  let fixture: ComponentFixture<SignupPage>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSignedOutAuth()] });
    fixture = TestBed.createComponent(SignupPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
