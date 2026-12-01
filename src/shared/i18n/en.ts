// Every UI string and error message lives here (NFR-10).
export const en = {
  appName: "CareDose",
  demoBanner: "DEMO DATA",
  offlineBanner: "You are offline. Recording is not available.",
  clockWarning:
    "This phone's clock looks wrong. Turn on automatic date and time in the phone settings.",
  navLabel: "Main",
  screens: {
    today: "Today",
    handover: "Handover",
    residents: "Residents",
    notifications: "Notifications",
    staff: "Staff",
    settings: "Settings",
  },
  signIn: {
    title: "Sign in",
    email: "Email",
    password: "Password",
    submit: "Sign in",
    submitting: "Signing in...",
    emailRequired: "Enter your email address.",
    emailInvalid: "Enter a complete email address.",
    passwordRequired: "Enter your password.",
    invalidCredentials: "The email or password is not correct.",
    notConfigured: "Sign-in is not set up on this app. Ask your admin.",
  },
  signOut: "Sign out",
  loading: "Loading...",
  accountInactive: {
    title: "Account deactivated",
    body: "This account has been deactivated, or it is not set up as a staff account yet. Ask your admin.",
  },
  accountUnavailable: {
    title: "Could not load your account",
    body: "Check the connection, then try again.",
    retry: "Try again",
  },
  residents: {
    add: "Add resident",
    addTitle: "Add resident",
    editTitle: "Edit resident",
    detailTitle: "Resident",
    showInactive: "Show inactive",
    empty: "No residents to show.",
    inactive: "Inactive",
    activeStatus: "Active",
    status: "Status",
    name: "Name",
    room: "Room",
    roomOptional: "Room (optional)",
    noRoom: "No room entered.",
    allergyNote: "Allergy note",
    allergyNoteOptional: "Allergy note (optional)",
    allergyNoteHelp:
      "Shown as written for staff to read. CareDose does not check it.",
    noAllergyNote: "No allergy note has been entered.",
    nameLength: "Enter a name of 2 to 100 characters.",
    save: "Save",
    saving: "Saving...",
    offlineSave: "You are offline. Changes cannot be saved.",
    checkBeforeRetry:
      "The change may or may not have been saved. Check the residents list before you try again.",
    cancel: "Cancel",
    backToList: "All residents",
    backToResident: "Back to the resident",
    edit: "Edit",
    deactivate: "Deactivate",
    reactivate: "Reactivate",
    confirmDeactivate:
      "Deactivate this resident? Unrecorded doses from today that are not yet Overdue will be cancelled. One whose time has passed will not come back, even if you reactivate. Overdue and Missed doses stay. The resident leaves the active list; their details are kept.",
    confirmReactivate:
      "Reactivate this resident? Doses start again at once, with no further check, for every prescription still active, also one with a later stop date, until that date. Cancelled doses whose time has passed do not come back. The resident returns to the active list.",
    yesDeactivate: "Yes, deactivate",
    yesReactivate: "Yes, reactivate",
    loadFailed: "The residents could not be loaded.",
    retry: "Try again",
  },
  notAllowed: {
    title: "Not allowed",
    body: "Your role cannot open this screen.",
  },
  notFound: {
    title: "Page not found",
    body: "There is no screen at this address.",
  },
  goHome: "Go to the start screen",
  // One message per code in API_DOCUMENTATION 1.2.
  errors: {
    NOT_AUTHENTICATED: "Please sign in again.",
    FORBIDDEN: "Your account is not allowed to do this.",
    VALIDATION_FAILED:
      "Some details are not valid. Check what you entered and try again.",
    NOT_FOUND: "This item could not be found. Reload and try again.",
    REASON_REQUIRED: "Enter a reason to continue.",
    DOSE_NOT_YET_DUE: "Recording for this dose has not opened yet.",
    DOSE_ALREADY_RECORDED: "This dose is already recorded.",
    RECORD_VOIDED:
      "The earlier record was voided. A supervisor must enter this dose again.",
    LATE_ENTRY_NOT_ALLOWED:
      "This dose is Missed. A late entry is not allowed for your role or at this time.",
    STALE_EVENT: "This dose is no longer on the schedule. Reload the list.",
    STALE_RECORD:
      "This record changed after you opened it. Reload it and check it before you try again.",
    NOT_RECORDED: "There is no current record to void.",
    PRESCRIPTION_INACTIVE: "This prescription is already stopped.",
    SLOT_IN_USE:
      "A prescription still uses this round time, so it cannot be turned off.",
    IDEMPOTENCY_CONFLICT:
      "The details changed after this was first sent. Close this form, check what was saved, then try again.",
    EMAIL_EXISTS: "An account with this email already exists.",
    STAFF_CREATE_FAILED:
      "The staff account was not created. You can try again.",
    APPEND_ONLY: "Saved records cannot be changed or deleted.",
  },
  genericError: "Something went wrong. Please try again.",
} as const;
