/** Format an API date-time as the local "YYYY-MM-DDTHH:mm" that datetime-local inputs take. */
export function toDateTimeInputValue(dateTime: string): string {
  const date = new Date(dateTime);
  const pad = (value: number) => String(value).padStart(2, '0');
  const day = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join('-');
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
