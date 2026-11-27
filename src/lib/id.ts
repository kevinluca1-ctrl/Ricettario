import { randomUUID } from 'expo-crypto';

/** New random id (UUID v4). UUIDs keep later cloud sync free of id clashes. */
export function newId(): string {
  return randomUUID();
}
