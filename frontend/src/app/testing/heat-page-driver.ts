import { Type } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AlertButton, AlertController, AlertOptions } from '@ionic/angular';
import { AthleteNameModalService } from 'src/app/services/athlete-name-modal.service';
import { ToastService } from 'src/app/services/toast.service';
import { FakeHeatsApi } from './fake-heats-api';

/**
 * Drives a heat page the way an admin does: choose an event, click things, answer dialogs.
 * Toasts, alerts and the name picker are captured so a test can state what was shown.
 */
export class HeatPageDriver<T> {
  readonly toasts: string[] = [];
  readonly alerts: AlertOptions[] = [];
  /** The names offered each time the name picker opened. */
  readonly offeredNames: string[][] = [];

  private pickedName: string | undefined;
  private alertAnswer?: { button: string; data?: Record<string, unknown> };

  private constructor(
    readonly fixture: ComponentFixture<T>,
    readonly api: FakeHeatsApi,
  ) {}

  static async open<T>(
    page: Type<T>,
    api: FakeHeatsApi,
  ): Promise<HeatPageDriver<T>> {
    const shown: { driver?: HeatPageDriver<T> } = {};
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([api.interceptor])),
        {
          provide: AlertController,
          useValue: { create: (options: AlertOptions) => shown.driver!.showAlert(options) },
        },
      ],
    });
    spyOn(TestBed.inject(ToastService), 'showToast').and.callFake((message) =>
      shown.driver!.toasts.push(message),
    );
    spyOn(
      TestBed.inject(AthleteNameModalService),
      'openAthleteSelectModal',
    ).and.callFake(async (names) => {
      shown.driver!.offeredNames.push(names());
      return shown.driver!.pickedName;
    });

    const fixture = TestBed.createComponent(page);
    const driver = new HeatPageDriver(fixture, api);
    shown.driver = driver;
    fixture.autoDetectChanges();
    await driver.settle();
    return driver;
  }

  /** Everything the page says, with a space between elements. */
  get text(): string {
    return this.textOf(this.find('ion-content'));
  }

  /** The next time the name picker opens, choose this name. */
  willPick(name: string | undefined): void {
    this.pickedName = name;
  }

  /** The next time an alert opens, press this button with these inputs filled in. */
  willAnswer(button: string, data: Record<string, unknown> = {}): void {
    this.alertAnswer = { button, data };
  }

  async chooseEvent(value: unknown): Promise<void> {
    const select = this.find('ion-select');
    Object.assign(select, { value });
    select.dispatchEvent(new CustomEvent('ionChange', { bubbles: true, detail: { value } }));
    await this.settle();
  }

  async pullToRefresh(): Promise<void> {
    this.find('ion-refresher').dispatchEvent(new CustomEvent('ionRefresh'));
    await this.settle();
  }

  async search(term: string): Promise<void> {
    const searchbar = this.find('ion-searchbar');
    Object.assign(searchbar, { value: term });
    searchbar.dispatchEvent(new CustomEvent('ionInput', { bubbles: true }));
    await this.settle();
  }

  /** Click the button with this title or text, within the first element that contains `within`. */
  async click(label: string, within?: string): Promise<void> {
    this.button(label, within).click();
    await this.settle();
  }

  /** Click the icon button with this icon in the list item or card that contains `within`. */
  async clickIcon(name: string, within: string): Promise<void> {
    const icon = this.scope(within).querySelector(`ion-icon[name="${name}"]`);
    if (!icon) throw new Error(`No ${name} icon in "${within}"`);
    icon.closest<HTMLElement>('ion-button')!.click();
    await this.settle();
  }

  isDisabled(label: string, within?: string): boolean {
    return !!(this.button(label, within) as HTMLIonButtonElement).disabled;
  }

  /** The table cell showing this text. */
  cell(text: string, within?: string): HTMLElement {
    const cells = this.scope(within).querySelectorAll<HTMLElement>('td');
    return this.pick(cells, (cell) => this.textOf(cell) === text, `cell "${text}"`);
  }

  async clickCell(text: string, within?: string): Promise<void> {
    this.cell(text, within).click();
    await this.settle();
  }

  async settle(): Promise<void> {
    for (let turn = 0; turn < 3; turn++) {
      await this.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
    }
  }

  /** Wait for something that takes real time, such as a modal opening. */
  async waitFor<R>(check: () => Promise<R>): Promise<NonNullable<R>> {
    for (let attempt = 0; attempt < 100; attempt++) {
      const result = await check();
      if (result) return result;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(`Timed out. The page says: ${this.text}`);
  }

  private find(selector: string): HTMLElement {
    const element = this.fixture.nativeElement.querySelector(selector);
    if (!element) throw new Error(`The page has no ${selector}`);
    return element;
  }

  private button(label: string, within?: string): HTMLElement {
    const buttons = this.scope(within).querySelectorAll<HTMLElement>(
      'ion-button, .stat-box',
    );
    return this.pick(
      buttons,
      (button) => button.title === label || this.textOf(button).includes(label),
      `button "${label}"`,
    );
  }

  /** The card or group whose heading contains this text, or the whole page. */
  private scope(heading?: string): HTMLElement {
    if (!heading) return this.fixture.nativeElement;
    const headings = this.fixture.nativeElement.querySelectorAll(
      'ion-item h3, ion-card-title, .group-title',
    ) as NodeListOf<HTMLElement>;
    const match = this.pick(
      headings,
      (element) => this.textOf(element).includes(heading),
      `heading "${heading}"`,
    );
    return match.closest<HTMLElement>('ion-item, ion-card, .heat-group')!;
  }

  private pick(
    elements: NodeListOf<HTMLElement>,
    matches: (element: HTMLElement) => boolean,
    description: string,
  ): HTMLElement {
    const found = Array.from(elements).find(matches);
    if (!found) throw new Error(`No ${description} on the page: ${this.text}`);
    return found;
  }

  private textOf(element: HTMLElement): string {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const texts: string[] = [];
    while (walker.nextNode()) texts.push(walker.currentNode.textContent ?? '');
    return texts.join(' ').replace(/\s+/g, ' ').trim();
  }

  private async showAlert(options: AlertOptions) {
    this.alerts.push(options);
    const answer = this.alertAnswer;
    this.alertAnswer = undefined;
    return {
      present: async () => {
        const button = options.buttons?.find(
          (candidate): candidate is AlertButton =>
            typeof candidate !== 'string' && candidate.text === answer?.button,
        );
        button?.handler?.(answer?.data);
      },
    };
  }
}
