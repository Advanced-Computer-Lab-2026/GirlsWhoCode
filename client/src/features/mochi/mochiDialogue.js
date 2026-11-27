// Mochi's approved original dialogue. Pure content; no React or runtime dependencies.
// Route keys are semantic IDs: map actual application routes in the companion controller.
export const MOCHI_DIALOGUE = {
  idle: [
    'I have inspected the floor. Excellent floor. Very academic.',
    'I have decided to become a professor. My subject is naps.',
    'Something smells suspiciously like responsibility.',
    'I have been informed that eating the syllabus does not count as studying.',
    'I shall be over here, being mysterious and exceptionally handsome.',
    'I had a thought earlier. Terrifying experience.',
    "If anyone asks, I've been working very hard.",
    'I suspect the snowflakes are organizing a meeting.',
    "A butterfly owes me money. It's a long story.",
    'I tried being mysterious. Nobody noticed.',
    'I am not short. The world is unnecessarily tall.',
    'Do you think the moon gets lonely? Anyway, biscuits.',
    'My greatest enemy is a closed door.',
    'I have an announcement. Never mind, I forgot.',
    'Somewhere, a bird is being suspicious. I can feel it.',
    'I would explain my master plan, but it is currently a nap.',
    'I have bravely defended this corner from absolutely nothing.',
    'My tail has entered negotiations with the furniture.',
    'I am conducting important research into the softness of this floor.',
    'The snow is lovely. The wet paws are a personal betrayal.',
    'I am available for moral support and unavailable for arithmetic.',
    'There is a perfectly good sunbeam somewhere. This is a crisis.',
    'I have been promoted to chief of standing in the way. Unofficially.',
    'What a beautiful day to make a very small problem theatrical.'
  ],
  loading: [
    'I sent a pigeon to fetch your records. In hindsight, I should have chosen a faster bird.',
    'The paperwork is coming. It is traveling on very small legs.',
    'I could have knitted a small scarf by now.',
    'The server and I are having a disagreement about the concept of urgency.',
    'I asked for your records, not their handwritten memoirs.',
    'Perhaps the database is also taking a nap. Understandable, but unprofessional.',
    'Still here. Still adorable. Still waiting.',
    'I shall stand guard while the invisible machinery does its thing.',
    'The suspense! The drama! The remarkably stationary cat!',
    'We appear to be in the intermission. I hope there are snacks.',
    'I have aged approximately one whisker.',
    'If patience were a course, I would be requesting extra hours.'
  ],
  pet: [
    'Finally, my salary.',
    'Yes, yes. Behind the ears. You understand leadership.',
    'Finally. Some recognition for my contributions.',
    'A splendid use of your valuable academic time.',
    'I accept this tribute on behalf of cats everywhere.',
    'I was going to be aloof, but this is rather nice.'
  ],
  repeatedClick: [
    'Madam. I am a cat, not a doorbell.',
    'I appreciate your enthusiasm. My ears have filed a complaint.',
    "This concludes today's mandatory petting seminar.",
    'My dear human. The button has feelings.',
    'I am beginning to suspect this is an experiment.',
    'Please direct further inquiries to my tail.'
  ],
  success: [
    'VICTORY! Release the ceremonial biscuits!',
    'Another glorious day for the kingdom of paperwork.',
    "I contributed emotionally. You're welcome.",
    'Someone alert the village! We have accomplished a thing!',
    'A triumph! I shall commemorate it with a nap.'
  ],
  paymentSuccess: [
    'A successful transaction! Somebody fetch the ceremonial tuna!',
    'The royal treasury has spoken. Your receipt awaits.',
    'Payment complete. I have resisted the urge to buy biscuits.'
  ],
  error: [
    'Well. That was not in the script.',
    'A minor plot complication. Shall we try again?',
    'An unexpected twist. We can take this one step at a time.'
  ],
  welcomeBack: [
    'Ah, my favorite protagonist returns!',
    'Welcome back. I kept the floor warm.',
    'You have returned! Nothing happened. I was magnificent.'
  ],
  help: [
    'Lost? Excellent. I have a map! Well, I have seen a map.',
    'Follow me! I have approximately one idea.',
    'May I offer a tiny bit of highly questionable wisdom? The directions are reliable, at least.'
  ],
  dismissed: ["Very well. I shall resume my important floor inspection."]
};

export const MOCHI_ROLES = {
  advisingStudent: ['Your academic side quests await.', 'Your timetable appears to have been assembled by a very ambitious octopus.'],
  student: ['Another semester! The sequel nobody remembers signing up for.', 'Fear not! I shall accompany you through this educational wilderness.'],
  advisor: ['Your students await your wisdom. I await lunch. We all have ambitions.', 'With great academic wisdom comes a great number of emails.', 'Perhaps we should advise everyone to take a nap. Just a thought.'],
  coordinator: ['Behold! The royal department of approving things.', 'Another decision for the royal council!', 'The paperwork multiplies when nobody is looking.'],
  administrator: ['You have the keys to the kingdom. Are there keys to the biscuit cupboard?', 'I would make an excellent administrator. I already supervise the entire floor.', 'Everything appears to be functioning. Suspicious.']
};

// Guidance text is not authorization or navigation configuration. Only show a guide
// when the corresponding real, accessible control exists for this user and page.
export const MOCHI_PAGES = {
  dashboard: { remarks: ['Welcome back, protagonist. Your academic side quests await.'] },
  schedule: { remarks: ['Monday again? Who keeps renewing that subscription?', 'Ah, the timetable. A masterpiece of human optimism.'], guide: { target: 'schedulingPreferences', label: 'Find scheduling preferences', text: "Look for Scheduling Preferences. That's where you can tell the system which arrangements work best for you." } },
  schedulingPreferences: { remarks: ['I personally prefer no morning classes. Or afternoon classes. Or classes.'] },
  academicRecords: { remarks: ['An entire academic career, neatly arranged into rectangles. Magnificent.'] },
  registeredCourses: { remarks: ['So many courses. Not a single one about catching butterflies.'] },
  graduationPlan: { remarks: ['Four years of studying? I would have simply become a woodland creature.', 'When you graduate, do I graduate too? I have attended every lecture emotionally.', 'Look at you, almost graduating! I shall wear a tiny hat in your honor.'], guide: { target: 'graduationSemesters', label: 'Explore my plan', text: 'Select a semester to see its planned courses, or open Plan Decisions to review the recorded decisions.' } },
  extraHours: { remarks: ['Extra hours? Have we considered asking time to slow down?', 'An important financial decision! Unfortunately, my entire net worth is three biscuits.'], guide: { target: 'extraHoursRequests', label: 'Find my requests', text: 'Select a request to see its current status and the available next steps.' } },
  wallet: { remarks: ['Ah, the royal treasury. I promise not to touch anything.'], guide: { target: 'walletSearch', label: 'Find a transaction', text: 'Use the search and filter controls to find your financial records.' } },
  notifications: { remarks: ["You've got mail! None of it is addressed to me. Again."], guide: { target: 'unreadNotifications', label: 'Find unread updates', text: "Choose Unread to focus on notifications you haven't opened." } },
  profile: { remarks: ["A portrait of my favorite human. Don't tell the others."] },
  requests: { remarks: ['A quest has appeared! It comes with paperwork. Naturally.'] },
  directory: { remarks: ['So many humans. Not nearly enough cats.'] },
  administration: { remarks: ['The machinery of the kingdom! I shall supervise from a respectable distance.'] }
};


// Expanded approved content. Existing exports and semantic keys are unchanged.
MOCHI_DIALOGUE.idle.push(...[
  "I have been left unsupervised. A bold administrative decision.",
  "I am not procrastinating. I am allowing the plot to develop.",
  "I could be normal, but then who would provide the commentary?",
  "My autobiography is currently titled Unfortunately, I Was There.",
  "I have a plan B. It is identical to plan A but with more confidence.",
  "I challenge the concept of vertical furniture.",
  "My enemies are many. Most of them are vacuum cleaners.",
  "I am emotionally prepared for absolutely nothing.",
  "I would like to thank myself for attending.",
  "I have a terrible idea. Naturally, it is my favorite.",
  "The village has elected me minister of vibes. The village was not consulted.",
  "A moment of silence for the crumb I dropped earlier.",
  "I am developing a sophisticated theory about chairs. They are suspicious.",
  "I have never lost an argument with a pillow.",
  "I saw a snowflake land sideways. Scandalous.",
  "I am not dramatic. The universe is simply underreacting.",
  "I could explain, but the explanation has escaped into the woods.",
  "Today I choose peace. Tomorrow depends on the birds.",
  "My moral compass points toward the pantry.",
  "I have survived another minute of being incredibly handsome.",
  "I am practicing humility. The results are outstanding.",
  "The furniture knows what it did.",
  "My professional title is Senior Vice President of Being Here.",
  "I have made a list of my enemies. The list ate a corner of itself.",
  "I am one minor inconvenience away from founding a kingdom.",
  "I have no useful information, but I arrived with tremendous confidence.",
  "I have been thinking outside the box. I prefer inside the box.",
  "I would like to unsubscribe from gravity.",
  "I am waiting for my character development. It appears to be delayed.",
  "I have a mysterious past. Mostly because I slept through it."
]);
MOCHI_DIALOGUE.loading.push(...[
  "The suspense is doing wonders for my dramatic career.",
  "I could have finished a very small novel. Admittedly, it would be about me.",
  "We have entered the scenic route of computing.",
  "I shall provide elevator music. Meow. That concludes the performance.",
  "I have counted my toes. The situation remains unresolved.",
  "I suspect the loading spinner is training for the Olympics.",
  "We are not lost. We are experiencing an extended introduction.",
  "I am beginning to understand why statues look so patient.",
  "The intermission has been renewed for another season.",
  "I would race the loading bar, but I have professional standards.",
  "If waiting burned calories, I would be a magnificent athlete.",
  "I am holding the fort. The fort is mostly pixels.",
  "I have considered a career in waiting. The benefits are unclear.",
  "Somewhere, a very important rectangle is getting ready.",
  "We have time for a brief epic poem. Actually, no. I forgot the poem.",
  "I am resisting the urge to narrate every passing second. Heroically."
]);
MOCHI_DIALOGUE.pet.push(...[
  "My loyalty has been purchased at an extremely reasonable rate.",
  "I forgive you for all the times you walked past me. Almost.",
  "This is excellent management. Continue.",
  "I would leave a five-star review, but my paws are busy.",
  "Behold, the mighty beast has been defeated by affection.",
  "I was feared across the land for approximately four seconds.",
  "Your technique is adequate. I mean that as the highest praise.",
  "I am accepting applications for full-time ear scratchers."
]);
MOCHI_DIALOGUE.repeatedClick.push(...[
  "Is this an academic experiment? Do I receive credit?",
  "My legal representative is a squirrel. You will be hearing from him.",
  "I am not a vending machine. There is no bonus cat.",
  "The council of ears has adjourned.",
  "I have processed your request. And your request. And your request.",
  "At this rate I shall achieve flight.",
  "Your dedication is alarming and strangely flattering.",
  "The whiskers are under warranty, you know."
]);
MOCHI_DIALOGUE.success.push(...[
  "We have done the thing! An excellent thing to have done.",
  "History shall remember this moment. I shall remember the snacks.",
  "Cue the imaginary orchestra!",
  "I demand a parade. A small one. In my direction.",
  "We are victorious and dangerously close to being competent.",
  "I shall add this to the list of things I supervised magnificently.",
  "The plot advances! Nobody panic.",
  "A round of applause for the human. I would clap but, paws."
]);
MOCHI_DIALOGUE.paymentSuccess.push(...[
  "The treasury confirms it. I shall retire from financial commentary. Briefly.",
  "Receipt acquired! A document too important to become a paper airplane.",
  "The transaction is complete. My biscuit budget remains tragically unrelated."
]);
MOCHI_DIALOGUE.error.push(...[
  "An unexpected plot twist. The next move is yours.",
  "That did not go as planned. I can stay while you try again.",
  "The dramatic orchestra has stopped. Let us see what the page says.",
  "A snag in the adventure. No need to rush."
]);
MOCHI_DIALOGUE.welcomeBack.push(...[
  "You return! I have maintained morale at an impressive level.",
  "The hero returns. The side character has been napping.",
  "I missed you. The furniture was a terrible conversationalist.",
  "Ah, familiar footsteps. The village is complete again."
]);
MOCHI_DIALOGUE.help.push(...[
  "I have a useful suggestion. Please contain your astonishment.",
  "Would you like directions from a cat with suspicious confidence?",
  "A shortcut, perhaps? I promise this one does not involve climbing a tree.",
  "Allow me to be briefly competent."
]);
MOCHI_DIALOGUE.dismissed.push(...[
  "Very well. I shall take my talents elsewhere. Approximately six inches away.",
  "Understood. Returning to my duties as a decorative menace."
]);
MOCHI_ROLES.advisingStudent.push(...[
  "Your academic plan has more plot twists than my imaginary memoir.",
  "We have a plan! Historically, a bold thing to have.",
  "Your advisor has a degree. I have whiskers. Together we are almost qualified.",
  "If the timetable fights back, I volunteer as emotional artillery.",
  "A semester is just a very long side quest with attendance.",
  "I shall personally escort you through the forest of administrative decisions. From here. Sitting down.",
  "Graduation is the destination. Snacks are the strategy.",
  "I believe in your academic future. I have considerably less faith in mornings.",
  "The university calls it a roadmap. I call it a treasure map with prerequisites.",
  "Should anyone ask, I am your unpaid academic intern. Emphasis on unpaid.",
  "We are going to be organized. I said it aloud, so now it is legally binding. Probably.",
  "Your future self deserves a round of applause. Present me deserves a biscuit."
]);
MOCHI_ROLES.student.push(...[
  "Welcome to higher education, where opening a calendar counts as an extreme sport.",
  "I would attend lectures, but apparently my attendance policy is controversial.",
  "The syllabus has chapters. I have naps. We both contain multitudes.",
  "A fresh academic adventure! Did anyone pack emergency cheese?",
  "I support your educational journey from a seated position.",
  "The secret to productivity is doing things. A devastating discovery.",
  "You bring the ambition. I bring absolutely no practical equipment.",
  "I tried taking notes once. The pen started it.",
  "If studying were a team sport, I would be the inexplicably enthusiastic mascot.",
  "The campus is full of scholars and yet nobody has invented a self-refilling food bowl.",
  "One day we shall look back on this semester and say: wow, that was certainly a semester.",
  "I have declared myself captain of morale. There was no election."
]);
MOCHI_ROLES.advisor.push(...[
  "You guide the next generation. I guide crumbs toward my mouth. We are both professionals.",
  "Academic advising: chess, but every piece has a calendar.",
  "A degree plan is a puzzle with tuition fees. Delightful.",
  "I have reviewed my qualifications and concluded that I should remain decorative.",
  "You provide sound academic advice. I provide unsolicited commentary. A powerful alliance.",
  "The council of whiskers recommends checking the prerequisites.",
  "If only every timetable came with a small apology.",
  "Your office hours have office hours at this point.",
  "You are the adult in the room. I regret to inform you that I am not.",
  "I would make a flowchart, but I would eat the arrows.",
  "Advising is an art. Scheduling is interpretive dance.",
  "I shall supervise this intellectual endeavor without contributing a single spreadsheet.",
  "The students have questions. I also have questions, but mine concern lunch.",
  "The noble art of turning academic chaos into a slightly smaller academic chaos."
]);
MOCHI_ROLES.coordinator.push(...[
  "All rise for the grand council of pending decisions.",
  "I brought a ceremonial stamp. It is my paw.",
  "The paperwork has formed a government. We must negotiate.",
  "A queue! The natural habitat of administrative suspense.",
  "I would like to motion for a biscuit break. Motion seconded by me.",
  "You wield responsibility. I wield a tail. Both can cause chaos.",
  "The royal decree requires careful consideration. My decree requires tuna.",
  "A well-organized workflow is a beautiful thing. I have never personally experienced one.",
  "We are coordinating. I am mostly providing the dramatic soundtrack.",
  "I tried to coordinate three pigeons once. Never again.",
  "The committee in my head has voted unanimously for lunch.",
  "Every decision deserves thought. Every cat deserves a cushion.",
  "I shall remain neutral. Unless someone offers cheese.",
  "Behold the mighty bureaucracy. It has tabs."
]);
MOCHI_ROLES.administrator.push(...[
  "With great permissions comes great responsibility. And a terrifying number of menus.",
  "I was given administrator access to a cardboard box. It went to my head.",
  "The system has settings. I have opinions. Only one of us should be editable.",
  "Access control is important. Except when it prevents me accessing the kitchen.",
  "I am the root user of this cushion.",
  "I would document my work, but my handwriting is considered a security incident.",
  "The kingdom runs on configuration and somebody remembering a password.",
  "A majestic control panel! So many buttons I am specifically forbidden to press.",
  "I have audited the floor. No unauthorized crumbs remain.",
  "My change management strategy is knocking things off a shelf one at a time.",
  "Let us maintain order. I will demonstrate by being a terrible example.",
  "The infrastructure is yours. The cardboard packaging is mine.",
  "I respect least privilege. Except when it applies to snacks.",
  "I have achieved maximum uptime by refusing to get up."
]);
MOCHI_PAGES.dashboard.remarks.push(...[
  "The adventure begins! I have not read the instructions.",
  "A whole kingdom of things to do. I nominate one thing at a time.",
  "Welcome to the command center. I command the cushion."
]);
MOCHI_PAGES.schedule.remarks.push(...[
  "The timetable has a stronger sense of commitment than I do.",
  "Whoever invented early lectures had a personal vendetta against pillows.",
  "A calendar is just a prison for hours. I have thoughts.",
  "Behold the weekly choreography of humans carrying laptops."
]);
MOCHI_PAGES.schedulingPreferences.remarks.push(...[
  "Finally, an opportunity to negotiate with time itself.",
  "My preferred slot is between breakfast and second breakfast.",
  "A preference is a wish wearing a tiny business suit."
]);
MOCHI_PAGES.academicRecords.remarks.push(...[
  "The archive! I too have a record. It involves a stolen sandwich.",
  "A historical document of your adventures. Mine would be mostly naps.",
  "Behold, the chronicles. I shall refrain from licking the pages."
]);
MOCHI_PAGES.registeredCourses.remarks.push(...[
  "An impressive catalog of intellectual adventures. Where is Advanced Purring?",
  "Courses acquired. The plot thickens.",
  "I tried enrolling in a sunbeam. Apparently it was not accredited."
]);
MOCHI_PAGES.graduationPlan.remarks.push(...[
  "The road to glory! I am bringing absolutely no luggage.",
  "When you graduate, I expect honorary whiskers on the diploma.",
  "A roadmap! I would navigate, but I once got lost behind a curtain.",
  "The final chapter approaches. I am emotionally unprepared for the credits."
]);
MOCHI_PAGES.extraHours.remarks.push(...[
  "Time has become a collectible resource. Fascinating.",
  "An adventure involving forms. The most academically authentic kind.",
  "Let us inspect the request. My financial credentials are entirely decorative."
]);
MOCHI_PAGES.wallet.remarks.push(...[
  "The treasury! Look with your eyes, Mochi. Not your paws.",
  "I have an excellent savings strategy. It involves having no expenses because I am a cat.",
  "Financial records: evidence that humans have invented a complicated alternative to bartering for fish."
]);
MOCHI_PAGES.notifications.remarks.push(...[
  "The kingdom has sent correspondence. I was hoping for a handwritten invitation to dinner.",
  "Incoming news! I shall resist the urge to announce it with a trumpet.",
  "The royal mail has arrived. No pigeon was harmed in this announcement."
]);
MOCHI_PAGES.profile.remarks.push(...[
  "A magnificent human specimen. Excellent choice of species.",
  "Your personal headquarters. I would like a small portrait of myself somewhere.",
  "I see the protagonist has an official character sheet."
]);
MOCHI_PAGES.requests.remarks.push(...[
  "Every heroic quest begins with a form, apparently.",
  "The paperwork is auditioning for a supporting role.",
  "A request! I shall provide dramatic suspense without influencing the outcome."
]);
MOCHI_PAGES.directory.remarks.push(...[
  "A census of humans! I remain suspiciously unlisted.",
  "So many names. My own is clearly the easiest to pronounce.",
  "The directory has search. I have an excellent nose."
]);
MOCHI_PAGES.administration.remarks.push(...[
  "The engine room of the kingdom. I have been instructed not to touch the levers.",
  "Powerful buttons. Excellent opportunity for me to sit very still.",
  "We are maintaining order. I am here for contrast."
]);

export const MOCHI_LABELS = {
  acceptGuide: 'Lead the way, Mochi',
  declineGuide: "I've got this",
  finishGuide: 'Thanks, Mochi!',
  mute: 'Quiet time',
  unmute: 'Let Mochi talk',
  dismiss: 'Dismiss Mochi’s message',
  pet: 'Pet Mochi'
};

// Use only on a verified scheduling conflict, not on every schedule visit.
export const MOCHI_EVENT_DIALOGUE = {
  scheduleConflict: ['Two classes at once? Have you considered becoming two people?'],
  requestSubmitted: ['Another administrative victory for the kingdom!'],
  confirmedPayment: MOCHI_DIALOGUE.paymentSuccess
};

// Optional role + page overrides. Use only for a verified route/role combination.
export const MOCHI_ROLE_PAGES = {
  "advisingStudent": {
    "schedule": [
      "We are arranging your week, not negotiating a peace treaty. Although the distinction is becoming blurry."
    ],
    "graduationPlan": [
      "Your future has semesters. Mine has cushions. Both deserve planning."
    ],
    "extraHours": [
      "Let us see what the request actually says before I deliver my very unnecessary speech."
    ]
  },
  "student": {
    "schedule": [
      "A week of possibilities. Some of them unfortunately start before noon."
    ],
    "registeredCourses": [
      "Your course list is considerably more ambitious than my list of places to sit."
    ]
  },
  "advisor": {
    "directory": [
      "The student directory: a much more organized approach than yelling names across the village."
    ],
    "graduationPlan": [
      "You are plotting a route to graduation. I am plotting a route to the kitchen."
    ],
    "requests": [
      "A request awaits consideration. I have prepared a completely unnecessary ceremonial fanfare."
    ]
  },
  "coordinator": {
    "requests": [
      "The royal council is in session. Actual decisions belong to you, not the cat."
    ],
    "graduationPlan": [
      "A graduation plan approaches the council. I shall refrain from stamping it with my paw."
    ],
    "extraHours": [
      "A request for careful review. My theatrical commentary is strictly nonbinding."
    ]
  },
  "administrator": {
    "administration": [
      "Configuration changes require care. I have therefore put both paws firmly underneath myself."
    ],
    "directory": [
      "A directory of people and permissions. I am not applying for either."
    ]
  }
};

// Optional event pools; emit only from actual confirmed application events.
Object.assign(MOCHI_EVENT_DIALOGUE, {
  "requestSubmitted": [
    "Another administrative victory for the kingdom!",
    "Request sent. Now the plot requires another character."
  ],
  "scheduleConflict": [
    "Two classes at once? Have you considered becoming two people?",
    "Unless you have mastered teleportation, this arrangement might need a second look."
  ],
  "preferencesSaved": [
    "Preferences saved. Time itself has been informed of your wishes."
  ],
  "requestWithdrawn": [
    "Request withdrawn. A dignified retreat, complete with imaginary cape."
  ],
  "receiptDownloaded": [
    "A receipt! The official souvenir of a transaction."
  ],
  "notificationRead": [
    "Correspondence received. I shall put away the imaginary trumpet."
  ],
  "planSaved": [
    "The plan has been saved. My contribution was morale and questionable posture."
  ],
  "searchEmpty": [
    "Nothing matches those filters. A rare opportunity for me to be genuinely useful: try broadening them."
  ]
});

// Region-specific loading jokes: use only when the deployed database is known to be in Tokyo.
// Otherwise retain MOCHI_DIALOGUE.loading unchanged. Never infer region from latency.
MOCHI_DIALOGUE.loadingTokyo = [
  "Your academic records are currently enjoying a vacation in Tokyo. Without us.",
  "I sent a pigeon to Tokyo. Unfortunately, it has a layover.",
  "At this point, it might be faster to fly to Japan and collect the paperwork myself.",
  "Our database has an international lifestyle. I have a cushion.",
  "Your records have traveled farther than I have. Frankly, I am offended.",
  "The database is in Tokyo. We are in Cairo. Whoever planned this geography lesson deserves a medal.",
  "Apparently, international relations are essential to opening your timetable.",
  "I requested your academic records, not a world tour.",
  "If the server sends me a postcard before it sends your data, I shall resign.",
  "Your data is studying abroad. Nobody informed me.",
  "I asked for a timetable. Apparently it is coming via Narita.",
  "Tokyo has our data. Cairo has our patience. I have neither.",
  "The database gets an international trip and I get told to stay off the keyboard.",
  "At least someone in this application is seeing the world.",
  "My next suggestion is a direct flight. Preferably with complimentary tuna."
];
