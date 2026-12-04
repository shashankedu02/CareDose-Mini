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
  signInLead: "For the staff of the home.",
  about: "About CareDose",
  notifications: {
    notBuilt:
      "Push alerts are not built yet. Overdue and Missed doses show on the Today and Handover screens.",
  },
  nothingHere: "Nothing here.",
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
      "Reactivate this resident? Doses do not restart on their own. A supervisor must confirm each prescription on this screen. Until a prescription is confirmed, no new doses are created for it, so no new dose will show as due, Overdue or Missed. The resident returns to the active list.",
    yesDeactivate: "Yes, deactivate",
    yesReactivate: "Yes, reactivate",
    loadFailed: "The residents could not be loaded.",
    retry: "Try again",
  },
  prescriptions: {
    title: "Prescriptions",
    add: "Add prescription",
    addTitle: "Add prescription",
    reviewTitle: "Check against the doctor's note",
    reviewHelp:
      "Compare every entry with the doctor's note before you save. A saved prescription cannot be edited.",
    stopTitle: "Stop prescription",
    resident: "Resident",
    activeGroup: "Active",
    stoppedGroup: "Stopped",
    empty: "No prescriptions to show.",
    loadFailed: "The prescriptions could not be loaded.",
    retry: "Try again",
    medicine: "Medicine name",
    strength: "Strength",
    strengthOptional: "Strength (optional)",
    quantity: "Quantity each time",
    unit: "Unit",
    chooseUnit: "Choose a unit",
    units: {
      tablet: "Tablet",
      capsule: "Capsule",
      ml: "ml",
      drops: "Drops",
      puff: "Puff",
      sachet: "Sachet",
      other: "Other",
    },
    note: "Instruction note",
    noteHelp:
      "As written on the doctor's note. Required when the unit is Other.",
    doctor: "Doctor's name",
    notedOn: "Date on the doctor's note",
    startDate: "Start date",
    endDate: "End date",
    endDateOptional: "End date (optional)",
    times: "Round times",
    unknownTime: "A round time that is no longer listed",
    repeatsDaily:
      "The chosen times repeat every day. Do not enter any other schedule here, including medicines taken only when needed.",
    pastTimes: "Times already past today are not prompted.",
    noTimes:
      "No round times are set up, so a prescription cannot be added yet. Ask your admin.",
    notEntered: "Not entered",
    review: "Review",
    change: "Change details",
    save: "Save",
    saving: "Saving...",
    cancel: "Cancel",
    back: "Back to the resident",
    inactiveResident:
      "This resident is inactive, so a prescription cannot be added.",
    offlineSave: "You are offline. Changes cannot be saved.",
    checkBeforeRetry:
      "The change may or may not have been saved. Check this resident's prescription list before you try again.",
    stop: "Stop prescription",
    stopEarlier: "Stop earlier",
    stopFrom: "Stop takes effect from",
    stopReason: "Stop reason",
    // Replacing one prescription with another (D-075).
    replace: {
      action: "Replace",
      title: "Replace prescription",
      oldTitle: "The old prescription",
      newTitle: "The new prescription",
      newHelp:
        "Enter every detail from the new doctor's note. Nothing is copied from the old prescription.",
      effectTitle: "What happens to the old prescription",
      stopsOn: "<medicine> stops on <date>.",
      cancelledTitle: "Will be cancelled",
      cancelledHelp: "Not recorded, and the time is still ahead.",
      cancelledNone: "No dose on the schedule will be cancelled.",
      staysTitle: "Will stay",
      staysHelp:
        "Doses already overdue or missed stay and can still be recorded. A dose whose time has passed also stays, even if it is still due. Recorded doses stay recorded.",
      staysNone: "No dose on the schedule stays from that date.",
      noSecond:
        "Where an old dose stays for a round on a date, the new prescription adds no dose for that round on that date.",
      listLimit:
        "Only doses already on the schedule are listed, about the next two days. List checked at <time>. A dose whose time passes before you save will stay.",
      newStarts: "The new prescription starts <date>.",
      save: "Replace prescription",
      checking: "Checking the old prescription's doses...",
      dosesFailed:
        "The old prescription's doses could not be loaded, so it cannot be replaced now.",
      inactive:
        "This prescription is no longer active, so it cannot be replaced. Ask the supervisor.",
      refused: "Some details were not accepted. Nothing was replaced.",
      checkField: "Check:",
    },
    // After a reactivation (D-065).
    awaiting: "Awaiting supervisor confirmation",
    awaitingHelp:
      "No new doses are created for it until a supervisor confirms.",
    awaitingCount: "Prescriptions waiting:",
    awaitingSummary:
      "No new doses are created for them until a supervisor confirms each one.",
    reactivateFirst: "Reactivate the resident before confirming.",
    confirm: "Confirm",
    confirmQuestion:
      "Start doses again for this prescription? First check every entry above against the doctor's note. Doses whose time is still ahead are created again. Doses whose time has passed stay cancelled.",
    yesConfirm: "Yes, confirm",
    // What a stop does to doses (D-059, D-060).
    stopEffect:
      "Doses from the date you choose that are not yet due, or due but not recorded, will be cancelled. Doses already overdue or missed stay and can still be recorded.",
    stopDate: "Stop from",
    stopDateHelp: "Today or later.",
    stopDateEarlierHelp: "Today or later, and before the current stop date.",
    reason: "Reason for stopping",
    reasonHelp: "Do not write resident names here.",
    continue: "Continue",
    confirmStop:
      "Stop this prescription from this date? This cannot be undone. The date can only be moved earlier.",
    yesStop: "Yes, stop",
    invalid: {
      medicine: "Enter a medicine name of 2 to 100 characters.",
      strength: "Use at most 100 characters.",
      quantity: "Enter a number above 0, at most 999, with at most 2 decimals.",
      unit: "Choose a unit.",
      noteLength: "Use at most 500 characters.",
      noteRequired: "Enter an instruction note when the unit is Other.",
      doctor: "Enter a doctor's name of 2 to 100 characters.",
      notedMissing: "Enter the date on the doctor's note.",
      notedFuture: "This date cannot be after today.",
      startMissing: "Enter a start date.",
      endBeforeStart: "The end date cannot be before the start date.",
      endBeforeToday: "The end date cannot be before today.",
      times: "Choose at least one round time.",
      stopDateMissing: "Enter the date to stop from.",
      stopDatePast: "This date cannot be before today.",
      stopDateLater: "Enter a date before the current stop date.",
      replaceStartPast: "A replacement cannot start before today.",
      replaceAfterStop:
        "This must not be after the date the old prescription already stops.",
      replaceEarlierRuns:
        "An earlier prescription is still running on this date. Choose a later date.",
      reason: "Enter a reason of 3 to 500 characters.",
    },
  },
  admin: {
    saving: "Saving...",
    cancel: "Cancel",
    retry: "Try again",
    offline: "You are offline. Changes cannot be saved.",
    slots: {
      title: "Round times",
      help: "Prescriptions use these times. A new time or switching one off starts tomorrow.",
      add: "Add a round time",
      label: "Name",
      time: "Time",
      order: "Position in the list",
      orderHelp: "A smaller number is shown first.",
      inUse: "In use",
      off: "Switched off",
      change: "Change",
      save: "Save changes",
      saveNew: "Add",
      empty: "No round times yet.",
      loadFailed: "The round times could not be loaded.",
      moveQuestion: "Move this round to <time> from tomorrow?",
      offQuestion: "Switch this round off from tomorrow?",
      effect:
        "Today's doses do not change. A dose already open for recording keeps its old time. Later doses not yet open are changed.",
      yes: "Yes, from tomorrow",
      no: "No, go back",
    },
    settings: {
      title: "Home settings",
      homeName: "Home name",
      isDemo: "This is demo data",
      early: "Recording opens this many minutes before the time",
      notify: "Reminder this many minutes before the time",
      overdue: "Overdue after this many minutes",
      missed: "Missed after this many minutes",
      lateLimit: "Hours a supervisor may still enter a Missed dose",
      horizon: "Hours ahead that doses are listed",
      save: "Save settings",
      saved: "Settings saved.",
      loadFailed: "The settings could not be loaded.",
      question: "Save these new times?",
      effectTimes:
        "New minutes apply only to doses not yet open for recording. Doses already open keep their times. A Missed dose stays Missed.",
      effectLate:
        "A new limit for late entries applies at once, also to doses already Missed.",
      yes: "Yes, save",
      no: "No, go back",
    },
    staff: {
      listTitle: "Accounts",
      add: "Add a staff member",
      help: "Nobody is deleted: what a person recorded keeps their name. Deactivate someone who should no longer use the app.",
      name: "Full name",
      email: "Email",
      role: "Role",
      roleHelp: "The role cannot be changed later.",
      chooseRole: "Choose a role",
      roles: {
        caregiver: "Caregiver",
        supervisor: "Supervisor",
        admin: "Admin",
      },
      create: "Create account",
      created: "Account created for <name>",
      temporary: "Temporary password:",
      once: "It is shown only now. Give it to the person yourself. They will be asked to change it.",
      done: "Done",
      active: "Active",
      inactive: "Deactivated",
      temporaryStill: "Has not changed the temporary password yet.",
      you: "This is you. You cannot deactivate yourself.",
      deactivate: "Deactivate",
      reactivate: "Reactivate",
      deactivateQuestion:
        "Deactivate this person? They will see nothing and record nothing in the app.",
      reactivateQuestion: "Let this person use the app again?",
      yesDeactivate: "Yes, deactivate",
      yesReactivate: "Yes, reactivate",
      loadFailed: "The staff list could not be loaded.",
    },
    invalid: {
      fullName: "Enter a full name of 2 to 100 characters.",
      email: "Enter a complete email address.",
      role: "Choose a role.",
      label: "Enter a name of 1 to 200 characters.",
      time: "Enter a time.",
      homeName: "Enter the home name, at most 200 characters.",
      whole: "Enter a whole number from <min> to <max>.",
      missedAfterOverdue: "Missed must be later than Overdue.",
    },
    problem: {
      timeTaken:
        "Another round time in use already has this time. Nothing was saved.",
      refused: "Some details were not accepted. Nothing was saved.",
      check: "Check:",
      unsure:
        "It may or may not have been saved. Check the list before you try again.",
    },
  },
  passwordChange: {
    title: "Choose your own password",
    body: "You are using a temporary password. Choose a new one to continue.",
    password: "New password",
    again: "New password again",
    save: "Save password",
    saving: "Saving...",
    offline: "You are offline. The password cannot be changed.",
    short: "Use at least 8 characters.",
    different: "The two passwords are not the same.",
    same: "Choose a password that is not the temporary one.",
    weak: "This password is too easy to guess. Choose a longer one.",
    failed: "The password was not changed. Check the connection and try again.",
    notNoted:
      "The password was changed, but this could not be saved. Press Save password again.",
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
  doses: {
    loadFailed: "The doses could not be loaded.",
    retry: "Try again",
    refreshFailed:
      "The list could not be updated. What it shows may be out of date.",
    tooMany:
      "There are too many doses to show here, so some are missing. Tell your supervisor.",
    updatedAt: "Updated",
    empty: "No doses to show.",
    earlierTitle: "Earlier",
    earlierHelp:
      "Overdue and Missed doses from the last 24 hours that nobody has recorded.",
    todayTitle: "Rounds",
    history: {
      title: "History",
      from: "From",
      to: "To",
      show: "Show",
      badRange: "The first date must not be after the last date.",
      empty: "No doses in these dates.",
      loadFailed: "The history could not be loaded.",
      tooMany:
        "There are too many doses in these dates, so some would be missing. Choose fewer dates.",
      corrected: "This record was corrected.",
      open: "Open this dose",
    },
    chain: {
      title: "All entries for this dose",
      original: "First entry",
      correction: "Correction",
      removal: "Record removed",
      standsNow: "counts now",
      replaced: "replaced, kept",
      happened: "Happened",
      enteredBy: "Entered by",
      unknown: "unknown",
      loadFailed: "The earlier entries could not be loaded.",
    },
    correction: {
      title: "Supervisor changes",
      help: "Nothing is deleted. Every entry stays and can be seen.",
      correct: "Correct this record",
      remove: "Remove this record",
      enterAgain: "Enter this dose again",
      what: "What happened?",
      planned: "Planned: <quantity>",
      whyCorrect: "Say what was wrong.",
      whyRemove: "Say why it is being removed.",
      whyAgain: "Say why it is being entered again.",
      removeEffect:
        "The dose will show as not recorded. Only a supervisor can enter it again. The removed entry stays in the list.",
      saveCorrection: "Save correction",
      saveAgain: "Save entry",
      yesRemove: "Yes, remove",
      cancel: "Cancel",
      savedCorrection: "Saved. The correction now counts.",
      savedAgain: "Saved. This dose is recorded again.",
      savedRemoval: "Removed. This dose is now not recorded.",
      changedWhileOpen:
        "This record changed while the form was open. Press Cancel and read it again.",
      invalid: {
        outcome: "Choose Given, Skipped or Refused.",
      },
      problem: {
        stale:
          "Someone else changed this record, so nothing was saved. Press Cancel, read it again, then decide.",
        notRecorded: "There is no record to remove. Nothing was saved.",
        forbidden: "Only a supervisor can do this. Nothing was saved.",
        reason: "A reason is needed. Nothing was saved.",
        invalid:
          "Some details were not accepted. Nothing was saved. Check the time and the quantity.",
        unsure:
          "It is not known whether this was saved. Check the entries for this dose before you try again.",
      },
    },
    handover: {
      window: "Doses from the last 24 hours.",
      needsTitle: "Not recorded",
      needsHelp:
        "Due, Overdue and Missed doses that nobody has recorded. Overdue first.",
      afterMissedTitle: "Recorded after it was Missed",
      afterMissedHelp:
        "Doses that were Missed and then entered by a supervisor.",
      differsTitle: "Recorded with a different quantity",
      differsHelp:
        "Doses recorded with a quantity that is not the one on the prescription.",
    },
    recordedBy: "by",
    differentQuantity: "Different quantity given",
    afterMissed: "Recorded after it was Missed",
    voided: "A record was removed. A supervisor must enter this dose again.",
    // One constant for the owner-approved wording (D-060, D-068).
    stoppedNotice:
      "Prescription stopped on <date>. Confirm with the supervisor before giving",
    willStop: "Will stop on <date>",
    status: {
      scheduled: "Not yet due",
      due: "Due",
      overdue: "Overdue",
      missed: "Missed",
      given: "Given",
      skipped: "Skipped",
      refused: "Refused",
      recorded: "Recorded",
      cancelled: "Cancelled",
    },
    sheet: {
      title: "Record dose",
      back: "Back to Today",
      resident: "Resident",
      room: "Room",
      medicine: "Medicine",
      quantity: "Planned quantity",
      time: "Time",
      date: "Date",
      status: "Status",
      allergy: "Allergy note",
      instruction: "Instruction note",
      noInstruction: "No instruction note has been entered.",
      sentence:
        "You are confirming what you did. CareDose cannot check that the medicine was taken.",
      given: "Given",
      skipped: "Skipped",
      refused: "Refused",
      differentQuantity: "Different quantity",
      saveAs: {
        given: "Save as Given",
        skipped: "Save as Skipped",
        refused: "Save as Refused",
      },
      change: "Choose again",
      quantityLabel: "Quantity given",
      reasonLabel: "Reason",
      why: {
        skipped: "Say why it was skipped.",
        refused: "Say why it was refused.",
        quantity: "Say why the quantity is different.",
        late: "This dose is Missed. Say why it is being entered late.",
        asked: "A reason is needed. Say why.",
      },
      happenedLabel: "When did this happen?",
      happenedHelp:
        "Enter the time it really happened. Nothing is filled in for you.",
      invalid: {
        quantity:
          "Enter a number above 0, at most 999, with at most 2 decimals.",
        reasonMissing: "Write a reason.",
        reasonLength: "Write 3 to 500 characters.",
        happenedMissing: "Enter the date and time.",
        happenedFuture: "This time has not happened yet.",
        happenedBefore: "This is before recording opened for this dose.",
      },
      saving: "Saving...",
      saved: "Saved. This dose is now recorded.",
      offline: "You are offline. Nothing can be recorded.",
      lateEntry:
        "This dose is Missed. You can still enter it. A reason and the real time are needed.",
      recordedTitle: "Already recorded",
      recordedLine: "Recorded by <name> at <time>.",
      notOpen: "Recording opens at <time>. Come back then.",
      missedCaregiver:
        "This dose is Missed. You cannot record it. Tell your supervisor.",
      voided: "A record was removed. A supervisor must enter this dose again.",
      cancelled:
        "This dose was cancelled. It was not recorded. If you already gave the medicine, tell your supervisor.",
      gone: "This dose is no longer on the list. It may have been cancelled. Nothing was recorded here.",
      checking: "Checking the latest state of this dose...",
      loadFailed: "This dose could not be loaded.",
      problem: {
        alreadyRecorded:
          "This dose was already recorded, so nothing new was saved. The saved record is shown.",
        lateCaregiver:
          "This dose is now Missed, so it was not recorded. Tell your supervisor.",
        lateSupervisor:
          "The time allowed for a late entry has passed, so it was not saved.",
        notYetDue: "Recording has not opened for this dose. Nothing was saved.",
        reasonNeeded:
          "A reason is needed now. This dose may have just become Missed. Nothing was saved.",
        savedAfterLoss:
          "The connection dropped, but this dose was saved. Check the record below.",
        unsure:
          "We could not tell if this was saved. Check the dose above. If it still shows as not recorded, press the same button again. It cannot be recorded twice.",
      },
    },
    awaiting: {
      title: "Awaiting supervisor confirmation",
      help: "No new doses are created for these until a supervisor confirms each one. Open the resident to see the prescription.",
      open: "Open",
      checkFailed:
        "Could not check which prescriptions are waiting for confirmation.",
    },
  },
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
  // The public page at "/". Every figure is shown with its source, and nothing
  // here may claim more than the app does.
  landing: {
    signIn: "Sign in",
    how: "See how it works",
    eyebrow: "For small old-age homes and orphanages in India",
    title: "Every scheduled dose ends recorded by a person, or flagged Missed.",
    lead: "CareDose is a phone-first web app for the people who give the medicines. It records what staff report. It is a demo, running on invented data.",
    mock: {
      caption: "Illustration with made-up data.",
      today: "Today",
      rounds: [
        {
          time: "Early morning, 7:00 AM",
          medicine: "DEMO Clearin eye drops",
          who: "DEMO Narasimhaiah, Room 6",
          status: "missed",
        },
        {
          time: "Breakfast, 8:15 AM",
          medicine: "DEMO Soothex syrup",
          who: "DEMO Philomena, Room 5",
          status: "overdue",
        },
        {
          time: "Breakfast, 8:15 AM",
          medicine: "DEMO Metora",
          who: "DEMO Basavaraju, Room 2",
          status: "given",
        },
      ],
    },
    problem: {
      title: "The problem",
      lead: "Older people often take many medicines at once. On paper or from memory, it is hard to tell later whether each dose was given, skipped, refused or forgotten.",
      source: "Source:",
      ageing: {
        a: "149",
        aUnit: "million",
        aText: "people in India were aged 60 or older in 2022 (10.5%).",
        b: "347",
        bUnit: "million",
        bText: "projected by 2050 (20.8%).",
        source: "UNFPA, India Ageing Report 2023.",
      },
      cost: {
        prefix: "US$",
        figure: "42",
        unit: "billion",
        text: "a year: the estimated worldwide cost of medication errors.",
        harm: "About half of all preventable harm in medical care is medication-related, and a quarter of that is severe or life-threatening.",
        source: "WHO, Medication Without Harm, 2022.",
      },
      many: {
        title: "Among older Indian adults, pooled prevalence:",
        items: [
          { figure: "49", label: "polypharmacy" },
          { figure: "31", label: "hyperpolypharmacy" },
          { figure: "28", label: "potentially inappropriate medication" },
        ],
        source:
          "Frontiers in Pharmacology, 2021, systematic review and meta-analysis.",
      },
      hospitals: {
        tag: "Hospitals, not care homes",
        figure: "34.11%",
        text: "median medication-error rate reported by a review of Indian hospital settings covering 40 studies and 307,106 people treated there (2014 to April 2025). The median comes from the studies that reported this rate, not all 40.",
        source:
          "Epidemiology of Medication Errors in Indian Hospital Settings: A Systematic Literature Review, Indian Journal of Critical Care Medicine, 2025.",
      },
      gap: "We found no published national figure for medication errors in care homes.",
    },
    built: {
      title: "What we built",
      steps: [
        {
          title: "The supervisor enters the prescription",
          text: "As written on the doctor's note, with the round times. CareDose never suggests, calculates or changes a dose.",
        },
        {
          title: "The caregiver records it once",
          text: "Given, Skipped or Refused. A second record of the same dose is not accepted.",
        },
        {
          title: "The system flags what nobody recorded",
          text: "With the default settings it marks a dose Overdue after 30 minutes and Missed after 2 hours, on its own.",
        },
      ],
      more: [
        {
          title: "Handover at shift change",
          text: "One list of what is not recorded and what was entered after it was Missed.",
        },
        {
          title: "History for each resident",
          text: "Every dose by date. A correction is kept beside the original entry.",
        },
      ],
      rolesTitle: "Three roles",
      roles: [
        {
          title: "Caregiver",
          text: "Sees the round list and records each dose.",
        },
        {
          title: "Supervisor",
          text: "Enters prescriptions, follows what is late, corrects records and hands over.",
        },
        {
          title: "Admin",
          text: "Creates staff accounts and sets round times.",
        },
      ],
    },
    design: {
      title: "Safety by design",
      points: [
        "Every dose record carries a name and a date.",
        "Records are append-only.",
        "Corrections are shown beside the original.",
        "Overdue and Missed are set by the system, not by staff.",
        "Roles limit who can enter prescriptions.",
        "The demo uses synthetic data only.",
      ],
      trail:
        "Together this creates a clear paper trail that makes unexplained changes visible.",
      limit:
        "CareDose records what staff report. It cannot check that a medicine was taken.",
    },
    next: {
      title: "What is next",
      items: [
        {
          title: "Push alerts",
          text: "Not built yet. Overdue and Missed doses show on screen only.",
        },
        {
          title: "Production deployment",
          text: "Not done. What you can open today is a demo.",
        },
        {
          title: "Clinical review",
          text: "The medical rules are still waiting for it.",
        },
      ],
    },
    footer: {
      team: "Team CareBridge",
      college:
        "B S Shashank Aradhya and Amrut Nanda, The Oxford College of Engineering, Bengaluru",
      reviewer: "Vishwas KR, medical workflow reviewer",
      rules: "Medical rules are provisional, pending clinical review.",
      scope:
        "A record-keeping tool, not medical advice. Not ready for real health data. All data shown is synthetic.",
    },
  },
} as const;
