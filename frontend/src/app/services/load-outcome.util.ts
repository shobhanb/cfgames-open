import { linkedSignal, Resource, Signal } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';
import { apiFailureMessage } from './api-call.util';

/** How a request ended: with a value, or with a message to show the user. */
export interface LoadOutcome<T> {
  value?: T;
  failure?: string;
}

/**
 * Turn a failed request into an outcome. A resource stops when its stream fails, so this is what
 * lets it keep listening for later refreshes.
 */
export function toOutcome<T>(
  request: Observable<T>,
  failure: string,
): Observable<LoadOutcome<T>> {
  return request.pipe(
    map((value) => ({ value })),
    catchError((error: unknown) => {
      console.error(failure, error);
      return of({ failure: apiFailureMessage(failure, error) });
    }),
  );
}

/**
 * The last value a resource loaded, kept while it loads again and when that fails.
 * It goes back to the fallback when `belongsTo` changes, such as to another event.
 */
export function lastLoaded<T>(
  resource: Resource<LoadOutcome<T> | undefined>,
  fallback: T,
  belongsTo: () => unknown = () => null,
): Signal<T> {
  return linkedSignal<{ owner: unknown; value: T | undefined }, T>({
    source: () => ({ owner: belongsTo(), value: resource.value()?.value }),
    computation: ({ owner, value }, previous) => {
      if (value !== undefined) return value;
      return previous && previous.source.owner === owner
        ? previous.value
        : fallback;
    },
  }).asReadonly();
}
