/* eslint-disable no-await-in-loop */
/*
 * Seeds demo data. Run after `npm run db:reset`.
 *
 *   Admin      admin@eventra.edu      Admin@123
 *   Organizer  organizer@eventra.edu  Organizer@123
 *   Student    student@eventra.edu    Student@123
 */
const {
  sequelize, User, Department, Category, Venue, Event, Registration, Feedback, Notification, Announcement,
} = require('../models');
const { generateTicketCode, slugify } = require('../utils/helpers');
const { templates } = require('../services/emailTemplates');

const img = (id, w = 1400) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;

const DAY = 24 * 60 * 60 * 1000;
const at = (days, hour = 10, minute = 0) => {
  const d = new Date(Date.now() + days * DAY);
  d.setHours(hour, minute, 0, 0);
  return d;
};

const pick = (arr, n) => [...arr].sort(() => Math.random() - 0.5).slice(0, n);

async function seed() {
  await sequelize.authenticate();
  console.log('[seed] clearing tables...');
  await sequelize.sync({ force: true });

  // ---------- Departments ----------
  const departments = await Department.bulkCreate([
    { name: 'Computer Science and Engineering', code: 'CSE', hodName: 'Dr. R. Lakshmi' },
    { name: 'Information Technology', code: 'IT', hodName: 'Dr. S. Prakash' },
    { name: 'Electronics and Communication Engineering', code: 'ECE', hodName: 'Dr. M. Kavitha' },
    { name: 'Electrical and Electronics Engineering', code: 'EEE', hodName: 'Dr. K. Senthil' },
    { name: 'Mechanical Engineering', code: 'MECH', hodName: 'Dr. A. Ramesh' },
    { name: 'Civil Engineering', code: 'CIVIL', hodName: 'Dr. P. Anitha' },
  ]);
  const dept = Object.fromEntries(departments.map((d) => [d.code, d]));

  // ---------- Categories ----------
  const categories = await Category.bulkCreate(
    [
      { name: 'Technical', color: '#2547D0', description: 'Hackathons, coding contests and tech talks' },
      { name: 'Workshop', color: '#0E9384', description: 'Hands-on learning sessions' },
      { name: 'Cultural', color: '#C11574', description: 'Music, dance, arts and fests' },
      { name: 'Sports', color: '#DC6803', description: 'Tournaments and athletics' },
      { name: 'Seminar', color: '#6941C6', description: 'Guest lectures and panel discussions' },
      { name: 'Placement', color: '#039855', description: 'Career readiness and recruitment drives' },
    ].map((c) => ({ ...c, slug: slugify(c.name) }))
  );
  const cat = Object.fromEntries(categories.map((c) => [c.name, c]));

  // ---------- Venues ----------
  const venues = await Venue.bulkCreate([
    { name: 'Main Auditorium', building: 'Admin Block', capacity: 600, imageUrl: img('photo-1503095396549-807759245b35', 800), facilities: ['Stage', 'Projector', 'Sound system', 'AC'] },
    { name: 'Seminar Hall A', building: 'CSE Block', capacity: 180, imageUrl: img('photo-1475721027785-f74eccf877e2', 800), facilities: ['Projector', 'AC', 'Podium'] },
    { name: 'Innovation Lab', building: 'IT Block', capacity: 60, imageUrl: img('photo-1522202176988-66273c2fd55f', 800), facilities: ['60 Workstations', 'Wi-Fi', 'Whiteboard'] },
    { name: 'Indoor Stadium', building: 'Sports Complex', capacity: 800, imageUrl: img('photo-1461896836934-ffe607ba8211', 800), facilities: ['Courts', 'Changing rooms', 'Seating'] },
    { name: 'Open Air Theatre', building: 'Central Lawn', capacity: 1000, imageUrl: img('photo-1501281668745-f7f57925c3b4', 800), facilities: ['Stage', 'Lighting rig'] },
    { name: 'Placement Cell Hall', building: 'Admin Block', capacity: 100, imageUrl: img('photo-1521737604893-d14cc237f11d', 800), facilities: ['Interview cabins', 'Projector'] },
  ]);
  const venue = Object.fromEntries(venues.map((v) => [v.name, v]));

  // ---------- Users ----------
  const admin = await User.create({ name: 'Priya Raman', email: 'admin@eventra.edu', password: 'Admin@123', role: 'admin', departmentId: dept.CSE.id, phone: '9876543210' });
  const organizer = await User.create({ name: 'Arun Kumar', email: 'organizer@eventra.edu', password: 'Organizer@123', role: 'organizer', departmentId: dept.CSE.id, phone: '9876501234', bio: 'Faculty coordinator, Technical Club' });
  const organizer2 = await User.create({ name: 'Divya Shankar', email: 'divya.s@eventra.edu', password: 'Organizer@123', role: 'organizer', departmentId: dept.ECE.id, bio: 'Cultural committee lead' });
  const student = await User.create({ name: 'Karthik Selvam', email: 'student@eventra.edu', password: 'Student@123', role: 'student', departmentId: dept.CSE.id, rollNumber: '21CS045', year: 4, phone: '9123456780' });

  const studentNames = [
    ['Meena Krishnan', 'IT'], ['Rahul Varma', 'CSE'], ['Sneha Iyer', 'ECE'], ['Vignesh Babu', 'MECH'],
    ['Harini Subramaniam', 'CSE'], ['Aditya Nair', 'EEE'], ['Keerthana Raj', 'IT'], ['Surya Prakash', 'CIVIL'],
    ['Nandhini Mohan', 'ECE'], ['Gokul Anand', 'CSE'], ['Pooja Venkatesh', 'IT'], ['Sanjay Murali', 'MECH'],
    ['Lavanya Ganesh', 'EEE'], ['Hari Haran', 'CSE'],
  ];
  const others = [];
  for (let i = 0; i < studentNames.length; i += 1) {
    const [name, code] = studentNames[i];
    others.push(
      await User.create({
        name,
        email: `${name.toLowerCase().split(' ')[0]}.${code.toLowerCase()}@eventra.edu`,
        password: 'Student@123',
        role: 'student',
        departmentId: dept[code].id,
        rollNumber: `2${1 + (i % 4)}${code.slice(0, 2)}${String(100 + i).padStart(3, '0')}`,
        year: 1 + (i % 4),
      })
    );
  }
  const students = [student, ...others];

  // ---------- Events ----------
  const desc = (lines) => lines.join('\n\n');
  const eventsData = [
    {
      title: 'HackNova 2026: 24-Hour Campus Hackathon', category: 'Technical', venue: 'Innovation Lab', organizer, dept: 'CSE',
      start: at(6, 9), end: at(7, 9), capacity: 60, featured: true, status: 'published',
      banner: img('photo-1504384308090-c894fdcc538d'),
      summary: 'Build a working prototype in 24 hours with a team of up to four. Mentors, meals and prizes worth Rs. 75,000.',
      tags: ['hackathon', 'prizes', 'teams'],
      description: desc([
        'HackNova is our flagship overnight hackathon. Form a team of two to four, pick a problem statement from one of the tracks and ship a working prototype by the next morning.',
        'Tracks: Smart Campus, HealthTech, Sustainability and Open Innovation. Industry mentors will be available throughout the night and final demos will be judged by a panel from partner companies.',
        'Bring your laptop, charger and student ID. Dinner, midnight snacks and breakfast will be provided.',
      ]),
    },
    {
      title: 'Cloud Native Workshop: Docker and Kubernetes', category: 'Workshop', venue: 'Innovation Lab', organizer, dept: 'IT',
      start: at(3, 10), end: at(3, 16), capacity: 50, status: 'published',
      banner: img('photo-1498050108023-c5249f4df085'),
      summary: 'A hands-on, lab based introduction to containers, images, Docker Compose and deploying to a Kubernetes cluster.',
      tags: ['devops', 'hands-on', 'certificate'],
      description: desc([
        'This one-day workshop takes you from your first container to a multi-service deployment on Kubernetes.',
        'Agenda: containers vs virtual machines, writing Dockerfiles, Compose for local development, Kubernetes pods, deployments and services, and a final mini project.',
        'Participants receive a certificate of completion. Laptops with Docker Desktop installed are recommended.',
      ]),
    },
    {
      title: 'Rhythm Fest: Inter-College Cultural Night', category: 'Cultural', venue: 'Open Air Theatre', organizer: organizer2, dept: null,
      start: at(12, 17, 30), end: at(12, 22), capacity: 900, featured: true, status: 'published',
      banner: img('photo-1501281668745-f7f57925c3b4'),
      summary: 'Live band performances, group dance, fashion walk and a DJ finale. Teams from twelve colleges compete for the overall trophy.',
      tags: ['music', 'dance', 'inter-college'],
      description: desc([
        'Rhythm Fest is the biggest cultural evening of the year. Twelve colleges compete across band, group dance, solo singing and fashion walk categories.',
        'Entry is free for registered students. Seating is first come, first served, so registered students should arrive by 5:00 PM.',
      ]),
    },
    {
      title: 'Placement Prep: Aptitude and Mock Interviews', category: 'Placement', venue: 'Placement Cell Hall', organizer, dept: null,
      start: at(9, 9, 30), end: at(9, 15, 30), capacity: 90, status: 'published',
      banner: img('photo-1521737604893-d14cc237f11d'),
      summary: 'Timed aptitude test followed by one-on-one mock interviews with alumni working at product companies.',
      tags: ['careers', 'final year', 'alumni'],
      description: desc([
        'Designed for final and pre-final year students preparing for the upcoming placement season.',
        'Morning: 60 minute aptitude assessment with detailed solutions. Afternoon: 20 minute mock technical and HR interviews with written feedback from alumni.',
        'Please carry two printed copies of your resume.',
      ]),
    },
    {
      title: 'Annual Sports Meet: Track and Field', category: 'Sports', venue: 'Indoor Stadium', organizer: organizer2, dept: null,
      start: at(20, 8), end: at(20, 17), capacity: 400, status: 'published',
      banner: img('photo-1461896836934-ffe607ba8211'),
      summary: 'Sprints, relays, long jump and shot put. Department-wise points table with the overall championship trophy.',
      tags: ['athletics', 'championship'],
      description: desc([
        'The annual sports meet brings every department together for a full day of track and field events.',
        'Events: 100m, 200m, 400m, 4x100m relay, long jump, high jump and shot put for both men and women.',
      ]),
    },
    {
      title: 'AI in Healthcare: Guest Lecture', category: 'Seminar', venue: 'Seminar Hall A', organizer, dept: 'CSE',
      start: new Date(Date.now() + 20 * 60 * 60 * 1000), end: new Date(Date.now() + 22 * 60 * 60 * 1000), capacity: 160, status: 'published',
      banner: img('photo-1475721027785-f74eccf877e2'),
      summary: 'How machine learning is being used for diagnostics, triage and drug discovery, with a live Q and A session.',
      tags: ['AI', 'guest lecture'],
      description: desc([
        'Our guest speaker, a senior data scientist working with a leading hospital network, will walk through real-world deployments of machine learning in clinical settings.',
        'Topics include medical image analysis, bias and fairness in clinical models, and the regulatory path to production.',
      ]),
    },
    {
      title: 'Resume Clinic with HR Leaders', category: 'Placement', venue: 'Placement Cell Hall', organizer, dept: null,
      start: at(5, 14), end: at(5, 17), capacity: 5, status: 'published',
      banner: img('photo-1517048676732-d65bc937f952'),
      summary: 'Small-group resume review with HR managers. Only five seats, so additional students are placed on the waitlist.',
      tags: ['resume', 'limited seats'],
      description: desc([
        'Bring a printed copy of your resume. HR leaders will review it line by line and suggest improvements for ATS screening and recruiter readability.',
        'Seats are intentionally limited to keep the session interactive.',
      ]),
    },
    {
      title: 'Robotics Bootcamp: Build a Line Follower', category: 'Workshop', venue: 'Innovation Lab', organizer, dept: 'ECE',
      start: at(25, 10), end: at(26, 16), capacity: 40, status: 'draft',
      banner: img('photo-1485827404703-89b55fcc595e'),
      summary: 'Two-day bootcamp on sensors, motor drivers and microcontroller programming. Each team takes home their robot.',
      tags: ['robotics', 'arduino'],
      description: desc([
        'Day one covers electronics fundamentals, sensors and motor drivers. Day two is dedicated to building and tuning a line follower robot.',
        'Kits are provided. A nominal fee will be announced before registrations open.',
      ]),
    },
    {
      title: 'Campus Photography Walk', category: 'Cultural', venue: 'Open Air Theatre', organizer: organizer2, dept: null,
      start: at(-10, 6, 30), end: at(-10, 9, 30), capacity: 50, status: 'completed',
      banner: img('photo-1452587925148-ce544e77e70d'),
      summary: 'A golden-hour photo walk across campus with tips on composition and editing. Best shots featured in the college magazine.',
      tags: ['photography'],
      description: desc([
        'A relaxed morning walk around the campus with the Photography Club. Phones and cameras are both welcome.',
      ]),
    },
    {
      title: 'Web Development Bootcamp: React Fundamentals', category: 'Workshop', venue: 'Innovation Lab', organizer, dept: 'CSE',
      start: at(-20, 10), end: at(-20, 17), capacity: 60, status: 'completed',
      banner: img('photo-1522202176988-66273c2fd55f'),
      summary: 'Components, state, hooks and calling APIs. Build and deploy a small project by the end of the day.',
      tags: ['react', 'frontend'],
      description: desc([
        'A full-day bootcamp for students who know basic HTML, CSS and JavaScript and want to start building modern single-page applications with React.',
      ]),
    },
    {
      title: 'Inter-Department Cricket Tournament', category: 'Sports', venue: 'Indoor Stadium', organizer: organizer2, dept: null,
      start: at(4, 8), end: at(4, 18), capacity: 200, status: 'cancelled',
      banner: img('photo-1531415074968-036ba1b575da'),
      cancellationReason: 'Ground maintenance has been extended. The tournament will be rescheduled next month.',
      summary: 'T10 format knockout tournament between department teams.',
      tags: ['cricket'],
      description: desc(['A one-day T10 knockout tournament between department teams. Squads of 12 per department.']),
    },
  ];

  const events = [];
  for (const e of eventsData) {
    events.push(
      await Event.create({
        title: e.title,
        summary: e.summary,
        description: e.description,
        categoryId: cat[e.category].id,
        venueId: venue[e.venue].id,
        organizerId: e.organizer.id,
        departmentId: e.dept ? dept[e.dept].id : null,
        startAt: e.start,
        endAt: e.end,
        registrationDeadline: e.status === 'published' ? new Date(e.start.getTime() - 2 * 60 * 60 * 1000) : null,
        capacity: e.capacity,
        bannerUrl: e.banner,
        status: e.status,
        isFeatured: Boolean(e.featured),
        tags: e.tags,
        cancellationReason: e.cancellationReason || null,
        publishedAt: e.status !== 'draft' ? new Date(Date.now() - 15 * DAY) : null,
      })
    );
  }
  const byTitle = (t) => events.find((e) => e.title.startsWith(t));

  // ---------- Registrations ----------
  const regs = [];
  const addReg = async (event, user, status, daysAgo) => {
    const r = await Registration.create({
      eventId: event.id,
      userId: user.id,
      status,
      ticketCode: generateTicketCode(),
      checkedInAt: status === 'attended' ? event.startAt : null,
      cancelledAt: status === 'cancelled' ? new Date() : null,
    });
    await sequelize.query('UPDATE registrations SET created_at = :d WHERE id = :id', {
      replacements: { d: new Date(Date.now() - daysAgo * DAY), id: r.id },
    });
    regs.push(r);
    return r;
  };

  const plan = [
    ['HackNova', 34], ['Cloud Native', 22], ['Rhythm Fest', 14], ['Placement Prep', 12],
    ['Annual Sports', 9], ['AI in Healthcare', 13], ['Campus Photography', 11], ['Web Development', 13],
    ['Inter-Department Cricket', 6],
  ];
  for (const [title, count] of plan) {
    const event = byTitle(title);
    const pool = pick(others, Math.min(count, others.length));
    for (let i = 0; i < pool.length; i += 1) {
      let status = 'confirmed';
      if (event.status === 'completed') status = i % 5 === 0 ? 'cancelled' : 'attended';
      if (event.status === 'cancelled') status = 'cancelled';
      await addReg(event, pool[i], status, 5 + Math.floor(Math.random() * 150));
    }
  }
  // full event + waitlist
  const resume = byTitle('Resume Clinic');
  for (let i = 0; i < 7; i += 1) await addReg(resume, others[i], i < 5 ? 'confirmed' : 'waitlisted', 3 + i);

  // demo student
  const sRegHack = await addReg(byTitle('HackNova'), student, 'confirmed', 4);
  const sRegAI = await addReg(byTitle('AI in Healthcare'), student, 'confirmed', 2);
  await addReg(byTitle('Cloud Native'), student, 'confirmed', 6);
  await addReg(byTitle('Campus Photography'), student, 'attended', 16);
  await addReg(byTitle('Web Development'), student, 'attended', 28);

  // ---------- Feedback ----------
  const comments = [
    'Very well organised and the mentors were helpful.',
    'Loved the hands-on format. Would attend again.',
    'Good content, but the session ran a little long.',
    'Great experience, learned a lot in one day.',
    'The venue was comfortable and the schedule was clear.',
  ];
  for (const r of regs.filter((x) => x.status === 'attended')) {
    if (Math.random() < 0.75) {
      await Feedback.create({
        eventId: r.eventId,
        userId: r.userId,
        rating: 3 + Math.floor(Math.random() * 3),
        comment: comments[Math.floor(Math.random() * comments.length)],
      });
    }
  }

  // ---------- Announcement ----------
  const announcement = await Announcement.create({
    title: 'Semester exam timetable released',
    message: 'The end semester examination timetable has been published on the college portal.\nPlease check your exam hall allocation at least two days before the first exam.',
    audience: 'students',
    priority: 'important',
    sendEmail: true,
    recipientsCount: students.length,
    createdById: admin.id,
  });

  // ---------- Notifications (history, already delivered) ----------
  const hack = byTitle('HackNova');
  const ai = byTitle('AI in Healthcare');
  const hackVenue = venue['Innovation Lab'];
  const aiVenue = venue['Seminar Hall A'];
  const history = [];
  const mailRow = (user, tpl, data, status, extra = {}) => {
    const r = templates[tpl]({ user, ...data });
    return {
      sendEmail: true,
      emailTo: user.email,
      emailSubject: r.subject,
      emailHtml: r.html,
      emailStatus: status,
      emailAttempts: status === 'failed' ? 3 : 1,
      emailSentAt: status === 'sent' ? new Date(Date.now() - 2 * DAY) : null,
      emailLastError: status === 'failed' ? 'Invalid login: 535-5.7.8 Username and Password not accepted' : null,
      ...extra,
    };
  };

  history.push({
    userId: student.id, type: 'account', title: 'Welcome to Eventra',
    message: 'Your account has been created. Explore upcoming events and register in one click.',
    link: '/events', isRead: true, readAt: new Date(), ...mailRow(student, 'welcome', {}, 'sent'),
  });
  history.push({
    userId: student.id, type: 'registration', eventId: hack.id, title: `Registered: ${hack.title}`,
    message: `Your seat is confirmed. Ticket code ${sRegHack.ticketCode}.`, link: `/events/${hack.id}`,
    ...mailRow(student, 'registrationConfirmed', { event: { ...hack.toJSON(), venue: hackVenue }, registration: sRegHack }, 'sent'),
  });
  history.push({
    userId: student.id, type: 'registration', eventId: ai.id, title: `Registered: ${ai.title}`,
    message: `Your seat is confirmed. Ticket code ${sRegAI.ticketCode}.`, link: `/events/${ai.id}`,
    ...mailRow(student, 'registrationConfirmed', { event: { ...ai.toJSON(), venue: aiVenue }, registration: sRegAI }, 'sent'),
  });
  for (const u of students) {
    history.push({
      userId: u.id, type: 'announcement', announcementId: announcement.id, title: announcement.title,
      message: announcement.message, link: '/notifications', metadata: { priority: 'important' },
      ...mailRow(u, 'announcement', { announcement }, u === others[3] ? 'failed' : 'sent'),
    });
  }
  const rhythm = byTitle('Rhythm Fest');
  history.push({
    userId: student.id, type: 'event_published', eventId: rhythm.id, title: `New event: ${rhythm.title}`,
    message: rhythm.summary, link: `/events/${rhythm.id}`, emailStatus: 'not_required',
  });
  const cricket = byTitle('Inter-Department Cricket');
  history.push({
    userId: others[1].id, type: 'event_cancelled', eventId: cricket.id, title: `Cancelled: ${cricket.title}`,
    message: `This event has been cancelled. Reason: ${cricket.cancellationReason}`, link: `/events/${cricket.id}`,
    ...mailRow(others[1], 'eventCancelled', { event: cricket }, 'sent'),
  });

  const created = await Notification.bulkCreate(history);
  // spread timestamps so the feed looks natural
  for (let i = 0; i < created.length; i += 1) {
    await sequelize.query('UPDATE notifications SET created_at = :d WHERE id = :id', {
      replacements: { d: new Date(Date.now() - (created.length - i) * 3 * 60 * 60 * 1000), id: created[i].id },
    });
  }

  console.log('[seed] done');
  console.log('');
  console.log('  Admin      admin@eventra.edu      Admin@123');
  console.log('  Organizer  organizer@eventra.edu  Organizer@123');
  console.log('  Student    student@eventra.edu    Student@123');
  console.log('');
}

seed()
  .catch((err) => {
    console.error('[seed] failed:', err);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
