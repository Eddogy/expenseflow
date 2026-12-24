// A long form has to show the right field by itself: the first marked one after a failed submit, and the one where the person
// types when the keyboard opens. The fields sign themselves in here, so the frame of the form does not have to know them.
import { createContext, useContext, useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import type { View } from 'react-native';

export type ViewRef = ComponentRef<typeof View>;

export interface FieldPlaces {
  marked: Set<ViewRef>;
  /** The field where the person types (one at most). */
  active: Set<ViewRef>;
}

export const FieldPlacesContext = createContext<FieldPlaces | null>(null);

/** For the outer View of a field: while it has an error or the cursor, the form can find it. */
export function useFieldPlace(error: string | undefined, focused = false): RefObject<ViewRef | null> {
  const ref = useRef<ViewRef>(null);
  const places = useContext(FieldPlacesContext);
  useSignIn(ref, places?.marked, Boolean(error));
  useSignIn(ref, places?.active, focused);
  return ref;
}

function useSignIn(ref: RefObject<ViewRef | null>, places: Set<ViewRef> | undefined, on: boolean) {
  useEffect(() => {
    const view = ref.current;
    if (!on || !view || !places) return;
    places.add(view);
    return () => void places.delete(view);
  }, [on, places, ref]);
}

export interface Place {
  top: number;
  bottom: number;
}

/** Where the field is inside `content`; null when it is no longer on the screen. */
export const placeOf = (field: ViewRef, content: ViewRef): Promise<Place | null> =>
  new Promise((done) => field.measureLayout(content, (_x, y, _width, height) => done({ top: y, bottom: y + height }), () => done(null)));

/** How far from the top of `content` the first marked field is, or null when no field is marked. */
export async function firstMarked(marked: ReadonlySet<ViewRef>, content: ViewRef): Promise<number | null> {
  const places = await Promise.all([...marked].map((field) => placeOf(field, content)));
  const first = Math.min(...places.map((place) => place?.top ?? Infinity));
  return Number.isFinite(first) ? first : null;
}
