import type { RoleDef, ScheduleEntry } from '../../core/rolesTypes';

/** Pure: the schedule entry that covers `hour` (0..24). Falls back to the last entry. */
export function entryAt(role: RoleDef, hour: number): ScheduleEntry {
  const found = role.schedule.find((e) => hour >= e.from && hour < e.to);
  return found ?? (role.schedule[role.schedule.length - 1] as ScheduleEntry);
}

/** Pure: how many roles' people are out and about at this hour (for the "fewer at night" rule). */
export function peopleOut(roles: readonly { role: RoleDef }[], hour: number): number {
  return roles.filter((r) => entryAt(r.role, hour).do !== 'away').length;
}
