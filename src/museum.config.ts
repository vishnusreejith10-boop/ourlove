/**
 * ─────────────────────────────────────────────────────────────
 *  OUR MUSEUM — central personalization file.
 *  Edit only this file (and drop files into /public) to make the
 *  whole museum yours. No application logic needs to change.
 * ─────────────────────────────────────────────────────────────
 */

export type RoomId = 'beginning' | 'first' | 'adventures' | 'little' | 'story' | 'forever';

export interface Memory {
  id: string;
  room: Exclude<RoomId, 'forever'>;
  title: string;
  date: string;
  message: string;
  /** Path under /public, e.g. '/photos/beach.jpg'. Leave '' for an elegant placeholder. */
  photo: string;
  /** Optional video under /public, e.g. '/videos/trip.mp4' */
  video?: string;
}

export const museumConfig = {
  museumName: 'Our Museum',
  tagline: 'A World Made for Us',
  partners: { player: 'Vishnu', companion: 'My Love' },
  monogram: 'V ♥ M',
  relationshipStart: '2023-02-14',
  anniversary: '2027-02-14',

  invitation:
    'You are cordially invited to walk through every moment that made us — one memory at a time.',

  /** Number of memories that must be discovered before the hidden Forever Room opens. */
  unlockAfter: 6,

  rooms: {
    beginning: { title: 'The Beginning', subtitle: 'How we met' },
    first: { title: 'Our First Memories', subtitle: 'Where it all started to feel like home' },
    adventures: { title: 'Our Adventures', subtitle: 'Every road we took together' },
    little: { title: 'Little Things', subtitle: 'The funny, the tiny, the everything' },
    story: { title: 'Our Story', subtitle: 'A timeline of us' },
    forever: { title: 'Forever Room', subtitle: 'Only for you' },
  } as Record<RoomId, { title: string; subtitle: string }>,

  memories: [
    { id: 'm1', room: 'beginning', title: 'Him', date: 'Before us', photo: '/photos/him.jpg',
      message: 'Just a guy in a suit who had no idea his whole world was about to change.' },
    { id: 'm2', room: 'beginning', title: 'Her', date: 'Before us', photo: '/photos/her.jpg',
      message: 'That smile. That tilt of the head. The exact moment everything began.' },
    { id: 'm3', room: 'beginning', title: 'The First Hello', date: '14 Feb 2023', photo: '/photos/p10.jpg',
      message: 'Replace this with the story of how you met.' },
    { id: 'm4', room: 'first', title: 'First Date', date: 'Mar 2023', photo: '/photos/p8.jpg',
      message: 'Add your first-date photo to /public/photos and set its path here.' },
    { id: 'm5', room: 'first', title: 'First Photo Together', date: 'Apr 2023', photo: '/photos/p9.jpg',
      message: 'The one we still look at.' },
    { id: 'm6', room: 'first', title: 'Cheek Kisses', date: 'May 2023', photo: '/photos/p7.jpg',
      message: 'The softest little moments, filtered with hearts.' },
    { id: 'm7', room: 'adventures', title: 'The Fort Day', date: 'Aug 2023', photo: '/photos/p4.jpg',
      message: 'Somewhere new, with someone who felt like home.' },
    { id: 'm8', room: 'adventures', title: 'Road Trip Selfie', date: 'Dec 2023', photo: '/photos/p3.jpg',
      message: 'The wrong turn that became the best day.' },
    { id: 'm9', room: 'adventures', title: 'Peace Out', date: 'Mar 2024', photo: '/photos/p12.jpg',
      message: 'Two goofballs, one car, endless roads.' },
    { id: 'm10', room: 'little', title: 'Midnight Laughs', date: 'Always', photo: '/photos/p6.jpg',
      message: 'Only we will ever understand this one.' },
    { id: 'm11', room: 'little', title: 'Stolen Kiss', date: 'Every day', photo: '/photos/p11.jpg',
      message: 'My favourite sound in the world.' },
    { id: 'm12', room: 'little', title: 'The Ring', date: 'Every morning', photo: '/photos/p5.jpg',
      message: 'A tiny ring, a very big promise.' },
    { id: 'm13', room: 'story', title: 'Chapter One', date: '2023', photo: '/photos/p10.jpg',
      message: 'Two strangers. One hello.' },
    { id: 'm14', room: 'story', title: 'Chapter Two', date: '2024', photo: '/photos/p4.jpg',
      message: 'Two hearts, learning each other.' },
    { id: 'm15', room: 'story', title: 'Chapter Three', date: '2025', photo: '/photos/p5.jpg',
      message: 'One story, still being written.' },
  ] as Memory[],

  /** Floating romantic lines the avatars say to each other. */
  dialogue: [
    'I would choose you in every room of every museum.',
    'Remember this one? I do.',
    'Walk slower. I want this to last.',
    'You are my favourite exhibit.',
    'Hold my hand?',
  ],

  /** Your Blender/Tripo busts, shown as sculptures on pedestals in The Beginning room. rotationY turns each to face visitors. */
  busts: [
    { model: '/models/him.glb', title: 'Him', x: -3.2, z: -12.5, rotationY: 0 },
    { model: '/models/her.glb', title: 'Her', x: 3.2, z: -12.5, rotationY: 0 },
  ],

  characters: {
    /**
     * model: path to a FULL-BODY GLB. Leave '' to use the built-in animated procedural rig (temporary avatar).
     * Rigged GLBs with clips (see `clips`) play through AnimationMixer with crossfades;
     * unrigged full-body GLBs get smooth whole-body procedural motion.
     */
    player: { name: 'Vishnu', model: '', height: 1.78, color: '#1d2a4a', skin: '#c68c66', hair: '#1b1410' },
    companion: { name: 'My Love', model: '', height: 1.6, color: '#151515', skin: '#9a6448', hair: '#0e0b0a' },
    /** Map your rigged clip names here when you provide rigged GLBs (optional). */
    clips: { idle: 'Idle', walk: 'Walk', run: 'Run', hug: 'Hug', dance: 'Dance', sit: 'Sit', kneel: 'Kneel', carry: 'Carry' } as Record<string, string>,
  },

  finale: {
    message: 'Every room in this museum leads to the same place — you.',
    question: 'Will you choose me, in every lifetime?',
    yes: 'Yes',
    notYet: 'Not yet',
    notYetReply: 'Take all the time you need. I will be right here, in every room.',
    loveLetter: `My love,

I built this little world because the real one is too big to hold everything I feel for you.
Every frame on these walls is a moment you made brighter.
Thank you for every laugh, every adventure, every quiet little thing.

Here is to every lifetime still ahead of us.

Forever yours,
Vishnu`,
    fireworks: true,
  },

  audio: {
    /** Put a licensed track at /public/audio/music.mp3 and set it here. Empty = built-in generated ambient pad. */
    music: '',
    finaleMusic: '',
    volume: 0.6,
  },
};

export type MuseumConfig = typeof museumConfig;
