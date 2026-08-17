// Organizer subscription packages — single source of truth for
// homepage pricing cards, registration flow, and Stripe checkout.
//
// `priceId` values should come from env vars in production.
// For Stripe test mode, we create prices dynamically if no priceId is set.

export const PACKAGES = [
  {
    id: 'starter',
    name: 'Starter',
    price: 2900, // cents
    priceDisplay: '$29',
    interval: 'month',
    users: 'Up to 5',
    maxEvents: 5,
    maxAttendeesPerEvent: 100,
    maxTeamMembers: 5,
    features: [
      'Up to 5 events',
      'Up to 100 attendees per event',
      '5 team members',
      'QR check-in',
      'Basic reports',
    ],
    highlight: false,
    // stripePriceId is resolved at runtime in API routes only
  },
  {
    id: 'growth',
    name: 'Growth',
    price: 5900,
    priceDisplay: '$59',
    interval: 'month',
    users: 'Up to 10',
    maxEvents: 15,
    maxAttendeesPerEvent: 500,
    maxTeamMembers: 10,
    features: [
      'Up to 15 events',
      'Up to 500 attendees per event',
      '10 team members',
      'QR check-in',
      'Advanced reports',
    ],
    highlight: false,
  },
  {
    id: 'professional',
    name: 'Professional',
    price: 9900,
    priceDisplay: '$99',
    interval: 'month',
    users: 'Up to 25',
    maxEvents: 50,
    maxAttendeesPerEvent: 2000,
    maxTeamMembers: 25,
    features: [
      'Up to 50 events',
      'Up to 2,000 attendees per event',
      '25 team members',
      'QR check-in',
      'Full analytics & reports',
      'Priority support',
    ],
    highlight: true,
  },
  {
    id: 'expanded',
    name: 'Expanded',
    price: 14900,
    priceDisplay: '$149',
    interval: 'month',
    users: 'Up to 50',
    maxEvents: 100,
    maxAttendeesPerEvent: 5000,
    maxTeamMembers: 50,
    features: [
      'Up to 100 events',
      'Up to 5,000 attendees per event',
      '50 team members',
      'QR check-in',
      'Full analytics & reports',
      'Priority support',
    ],
    highlight: false,
  },
  {
    id: 'custom',
    name: 'Custom',
    price: 19900,
    priceDisplay: '$199+',
    interval: 'month',
    users: '50+',
    maxEvents: -1, // unlimited
    maxAttendeesPerEvent: -1,
    maxTeamMembers: -1,
    features: [
      'Unlimited events',
      'Unlimited attendees',
      'Unlimited team members',
      'QR check-in',
      'Full analytics & reports',
      'Dedicated support',
    ],
    highlight: false,
  },
]

export function getPackageById(id) {
  return PACKAGES.find(p => p.id === id) || null
}
