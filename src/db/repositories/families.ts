import { asc, eq } from 'drizzle-orm';

import { newId } from '@/lib/id';

import { dishFamilies, dishFamilyMembers, originClaims, recipes } from '../schema/tables';
import type { I18nText, OriginStatus } from '../schema/types';
import type { AppDb } from '../types';

export type FamilyMemberRow = typeof dishFamilyMembers.$inferSelect;
export type OriginClaimRow = typeof originClaims.$inferSelect;
export type FamilyRow = typeof dishFamilies.$inferSelect;
export type FamilyView = FamilyRow & { members: FamilyMemberRow[]; claims: OriginClaimRow[] };

export type FamilyInput = {
  /** An existing family to join; null creates one (or reuses the one with the same label). */
  familyId: string | null;
  label: string;
  description: string;
  /** Language of the texts above ("de", "en", "it"). */
  language: string;
  originStatus: OriginStatus;
  originNote: string;
  members: {
    localName: string;
    language: string | null;
    placeId: string | null;
    keyDifferences: string[];
  }[];
  claims: { placeId: string; note: string }[];
};

const key = (value: string) =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

function text(language: string, value: string): I18nText | null {
  return value.trim() ? ({ [language]: value.trim() } as I18nText) : null;
}

export function listFamilies(db: AppDb): { id: string; label: string; members: number }[] {
  const members = db
    .select({ familyId: dishFamilyMembers.dishFamilyId })
    .from(dishFamilyMembers)
    .all();
  const counts = new Map<string, number>();
  for (const member of members) counts.set(member.familyId, (counts.get(member.familyId) ?? 0) + 1);
  return db
    .select()
    .from(dishFamilies)
    .orderBy(asc(dishFamilies.canonicalLabel))
    .all()
    .map((family) => ({
      id: family.id,
      label: family.canonicalLabel,
      members: counts.get(family.id) ?? 0,
    }));
}

export function getFamily(db: AppDb, familyId: string): FamilyView | null {
  const family = db.select().from(dishFamilies).where(eq(dishFamilies.id, familyId)).get();
  if (!family) return null;
  return {
    ...family,
    members: db
      .select()
      .from(dishFamilyMembers)
      .where(eq(dishFamilyMembers.dishFamilyId, familyId))
      .all(),
    claims: db.select().from(originClaims).where(eq(originClaims.dishFamilyId, familyId)).all(),
  };
}

/** The user's own recipes of a family, by title. */
export function listFamilyRecipes(db: AppDb, familyId: string): { id: string; title: string }[] {
  return db
    .select({ id: recipes.id, title: recipes.title })
    .from(recipes)
    .where(eq(recipes.dishFamilyId, familyId))
    .orderBy(asc(recipes.title))
    .all();
}

export function getRecipeFamily(db: AppDb, recipeId: string): FamilyView | null {
  const row = db
    .select({ familyId: recipes.dishFamilyId })
    .from(recipes)
    .where(eq(recipes.id, recipeId))
    .get();
  return row?.familyId ? getFamily(db, row.familyId) : null;
}

/**
 * Puts a recipe into a dish family (created, reused by label, or chosen) and records the
 * local names, places and origin claims. Existing names are kept, never duplicated. The
 * recipe's own text is not touched.
 */
export function saveRecipeFamily(db: AppDb, recipeId: string, input: FamilyInput): string {
  return db.transaction((tx) => {
    const all = tx.select().from(dishFamilies).all();
    const existing =
      all.find((family) => family.id === input.familyId) ??
      all.find((family) => key(family.canonicalLabel) === key(input.label));
    const familyId = existing?.id ?? newId();
    if (!existing) {
      tx.insert(dishFamilies)
        .values({
          id: familyId,
          canonicalLabel: input.label.trim(),
          descriptionI18n: text(input.language, input.description),
          originStatus: input.originStatus,
          originNotesI18n: text(input.language, input.originNote),
        })
        .run();
    } else if (input.originStatus === 'disputed' && existing.originStatus !== 'disputed') {
      // Several sources disagree: the family says so, whatever it said before.
      tx.update(dishFamilies)
        .set({
          originStatus: 'disputed',
          originNotesI18n: text(input.language, input.originNote) ?? existing.originNotesI18n,
        })
        .where(eq(dishFamilies.id, familyId))
        .run();
    }
    const known = new Set(
      tx
        .select({ name: dishFamilyMembers.localName })
        .from(dishFamilyMembers)
        .where(eq(dishFamilyMembers.dishFamilyId, familyId))
        .all()
        .map((member) => key(member.name)),
    );
    const recipe = tx.select().from(recipes).where(eq(recipes.id, recipeId)).get();
    const own = new Set(
      [recipe?.title, recipe?.dishLocalName].filter(Boolean).map((v) => key(v ?? '')),
    );
    for (const member of input.members) {
      if (known.has(key(member.localName))) continue;
      known.add(key(member.localName));
      tx.insert(dishFamilyMembers)
        .values({
          id: newId(),
          dishFamilyId: familyId,
          localName: member.localName.trim(),
          language: member.language,
          placeId: member.placeId,
          recipeId: own.has(key(member.localName)) ? recipeId : null,
          keyDifferencesI18n: member.keyDifferences.map(
            (d) => ({ [input.language]: d }) as I18nText,
          ),
          sources: [],
        })
        .run();
    }
    const claimed = new Set(
      tx
        .select({ place: originClaims.placeId })
        .from(originClaims)
        .where(eq(originClaims.dishFamilyId, familyId))
        .all()
        .map((claim) => claim.place),
    );
    for (const claim of input.claims) {
      if (claimed.has(claim.placeId)) continue;
      claimed.add(claim.placeId);
      tx.insert(originClaims)
        .values({
          id: newId(),
          dishFamilyId: familyId,
          recipeId: null,
          placeId: claim.placeId,
          claimNoteI18n: text(input.language, claim.note),
          sources: [],
        })
        .run();
    }
    tx.update(recipes).set({ dishFamilyId: familyId }).where(eq(recipes.id, recipeId)).run();
    return familyId;
  });
}

/** Other names of the dish in its family, for the "Also known as" row (not the recipe's own). */
export function alsoKnownAs(
  family: Pick<FamilyView, 'members'>,
  recipe: { title: string; dishLocalName: string | null },
): string[] {
  const own = new Set([key(recipe.title), key(recipe.dishLocalName ?? '')]);
  const seen = new Set<string>();
  const names: string[] = [];
  for (const member of family.members) {
    const k = key(member.localName);
    if (own.has(k) || seen.has(k)) continue;
    seen.add(k);
    names.push(member.localName);
  }
  return names;
}
