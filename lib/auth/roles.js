// Centralised role-group helpers. The API previously hard-coded
// `profile.role === 'admin'` everywhere which silently locked out
// super_admin (and management) users. Using these constants/helpers
// keeps the rules in one place.

// Full back-office admin powers: site-wide access, can approve / edit
// any event, manage users, see all admin pages.
export const ADMIN_ROLES = ['admin', 'super_admin']

// Roles that can create events. (Organizer + management create their
// own events; admins can create on behalf of anyone.)
export const EVENT_CREATOR_ROLES = ['admin', 'super_admin', 'organizer']

// Roles that can be assigned a check-in shift.
export const STAFF_ROLES = ['admin', 'super_admin', 'organizer', 'staff']

export function isAdmin(role) {
  return ADMIN_ROLES.includes(role)
}

export function canCreateEvents(role) {
  return EVENT_CREATOR_ROLES.includes(role)
}

export function canCheckInAttendees(role) {
  return STAFF_ROLES.includes(role)
}
