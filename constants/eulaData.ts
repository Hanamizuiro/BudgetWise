export type EULACategory = 'privacy' | 'terms' | 'contact';

export interface EULASection {
  id: string;
  category: EULACategory;
  title: string;
  content: string[];
}

export const EULA_SECTIONS: EULASection[] = [
  // SECTION A: PRIVACY POLICY
  {
    id: 'privacy-1',
    category: 'privacy',
    title: 'What Data We Collect & Why',
    content: [
      'To provide personalized recommendations and accurate campus navigation, we collect:',
      '',
      '• Account Information: Your name, email, and profile photo (via Google Sign-In or manual registration) to secure your account and enable community features.',
      '',
      '• Real-Time Location Data: Your current GPS coordinates to:',
      '  - Calculate walking distances to dining spots and campus services',
      '  - Show nearby restaurants on the interactive map',
      '  - Provide proximity-based recommendations',
      '  Note: Location is only accessed when you actively use the map or search features.',
      '',
      '• User Preferences: Your saved favorite spots, cuisine preferences, and dietary restrictions to power personalized "For You" recommendations.',
      '',
      '• Community Contributions: Reviews, ratings, photos, and reports you submit to maintain database accuracy and community safety.',
      '',
      '• Vendor Activity (if applicable): If you join a store as a vendor, we collect your menu updates, price changes, and business hours.',
    ],
  },
  {
    id: 'privacy-2',
    category: 'privacy',
    title: 'How We Protect Your Data',
    content: [
      'Your privacy is our priority:',
      '',
      '• Secure Storage: All data is encrypted and stored securely using Supabase with Row-Level Security (RLS) policies.',
      '',
      '• Compliance: We strictly comply with the Philippine Data Privacy Act of 2012 (R.A. 10173).',
      '',
      '• No Sale of Data: We will never sell your personal information, location history, email, or user activity to third parties or advertisers.',
      '',
      '• Access Control: Only authorized BudgetWise administrators can access aggregated analytics data for system improvements.',
    ],
  },
  {
    id: 'privacy-3',
    category: 'privacy',
    title: 'Your Privacy Rights',
    content: [
      'You have full control over your data. You can:',
      '',
      '• View & Update: Edit your profile, preferences, and saved spots anytime in Settings.',
      '',
      '• Delete Content: Remove your reviews, photos, or reports from the app.',
      '',
      '• Manage Notifications: Toggle push notifications for new reviews, price changes, or vendor updates.',
      '',
      '• Request Data Deletion: Contact administrators to permanently delete your account and all associated data.',
      '',
      '• Revoke Permissions: Disable location access through your device settings (note: map features will be limited).',
    ],
  },
  // SECTION B: TERMS OF SERVICE
  {
    id: 'terms-1',
    category: 'terms',
    title: 'What BudgetWise Is (And Isn\'t)',
    content: [
      'BudgetWise is a discovery and decision support platform for finding budget-friendly food and campus services at BulSU.',
      '',
      'We ARE:',
      '✓ A search and discovery tool for campus dining spots and services',
      '✓ A community-driven review and rating platform',
      '✓ A map-based navigation assistant for campus locations',
      '✓ A vendor dashboard for store owners to update menus and prices',
      '',
      'We ARE NOT:',
      '✗ A food delivery or ordering service (no payment processing)',
      '✗ A booking or reservation system',
      '✗ Responsible for the quality, safety, or availability of vendor products',
    ],
  },
  {
    id: 'terms-2',
    category: 'terms',
    title: 'Content Accuracy & Disclaimers',
    content: [
      '• Dynamic Information: Menu items, prices, hours, and availability are updated by vendors and the community. Information may change without notice.',
      '',
      '• User Responsibility: Always verify prices, opening hours, and availability directly with the vendor before visiting.',
      '',
      '• No Guarantees: BudgetWise does not guarantee the accuracy of crowdsourced data or vendor-submitted information.',
    ],
  },
  {
    id: 'terms-3',
    category: 'terms',
    title: 'Community Guidelines & User Conduct',
    content: [
      'By using BudgetWise, you agree to:',
      '',
      '✓ Provide honest, accurate reviews and ratings',
      '✓ Submit truthful information when reporting issues or updating prices',
      '✓ Respect other users and vendors in your reviews',
      '✓ Avoid posting offensive, discriminatory, or harmful content',
      '',
      'Prohibited Actions:',
      '✗ Creating fake reviews or manipulating ratings',
      '✗ Posting false information about vendors or services',
      '✗ Harassing other users or vendors',
      '✗ Attempting to exploit or hack the platform',
      '',
      'Consequences: Administrators reserve the right to hide, delete, or ban accounts that violate these guidelines.',
    ],
  },
  {
    id: 'terms-4',
    category: 'terms',
    title: 'Vendor & Store Owner Responsibilities',
    content: [
      'If you claim ownership of a store through the vendor dashboard:',
      '',
      '• Accuracy: You are responsible for keeping menu items, prices, descriptions, and business hours up to date.',
      '',
      '• Timely Updates: Update your menu when items are unavailable or prices change to avoid customer confusion.',
      '',
      '• Liability: BudgetWise is not liable for customer disputes, complaints, or issues arising from inaccurate or outdated information in your vendor dashboard.',
    ],
  },
  {
    id: 'terms-5',
    category: 'terms',
    title: 'Map Navigation & Safety',
    content: [
      '• Spatial Data: The map uses GPS coordinates and spatial algorithms to show locations and calculate distances.',
      '',
      '• Real-World Changes: Campus pathways, construction zones, and access routes may change due to events, weather, or maintenance.',
      '',
      '• User Safety: Always exercise personal judgment and prioritize your physical safety when navigating campus. BudgetWise is not liable for any inconvenience, accidents, or injuries incurred while using map features.',
    ],
  },
  {
    id: 'terms-6',
    category: 'terms',
    title: 'Reporting & Content Moderation',
    content: [
      '• Report System: Use the report feature to flag inappropriate reviews, incorrect information, or violations of community guidelines.',
      '',
      '• Admin Review: All reports are reviewed by administrators who may hide, delete, or take action on flagged content.',
      '',
      '• Transparency: Users who submit false reports may receive warnings or account restrictions.',
    ],
  },
  // CONTACT & SUPPORT
  {
    id: 'contact-1',
    category: 'contact',
    title: 'Questions & Data Privacy Requests',
    content: [
      'If you have questions about these terms, wish to report a violation, or want to exercise your data privacy rights, contact the BudgetWise Admin Team:',
      '',
      '📧 Email: budgetwise.bulsu@gmail.com',
      '',
      'Our team consists of BulSU BS Math-CS students, and we will respond to inquiries as promptly as possible.',
    ],
  },
];

export const EULA_INTRO = 
  'Welcome to BudgetWise! To ensure a safe, reliable, and privacy-respecting environment for the Bulacan State University (BulSU) community, please read our policies below. By using Budget Wise, you agree to these terms.';

export const EULA_FOOTER = `BudgetWise v1.0.0
BS Mathematics with Specialization in Computer Science
Bulacan State University
Academic Year 2025-2026`;
