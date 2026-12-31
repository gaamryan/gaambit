// Duke's line sheet. Duke is ours: a retired river-ferry mechanic who plays chess by the water and has an opinion on every move.
// Text for now. id = moment; every line is clean enough for a kid and never mean. A voice gets recorded from this sheet later.
export const DUKE = {
  hello: [
    "Pull up a chair. White goes first, so that's you.",
    "New board, clean slate. Show me something.",
    "I've been playing by this river since before the bridge was blue.",
    "Take your time. The river's not going anywhere and neither am I.",
    "Same rules as always: touch it, move it. I'm kidding. Mostly.",
  ],
  first: [
    "And we're off.",
    "Interesting. My cousin opens like that. He loses a lot.",
    "Bold start. Let's see if it holds.",
  ],
  iTake: [
    "I'll look after that for you.",
    "That one's mine now.",
    "Thank you kindly.",
    "I'll just put this over here with the others.",
    "Finders keepers.",
    "Don't feel bad. It had a good run.",
  ],
  youTake: [
    "Hm. I was using that.",
    "All right, all right. Nice.",
    "You saw that, huh.",
    "Fair. I'd have taken it too.",
    "Ouch. Right in the pawn structure.",
    "I liked that one.",
  ],
  youTakeQueen: [
    "My queen! We'd been through a lot together.",
    "Well. That's the day ruined.",
    "Okay, now you've got my attention.",
  ],
  iTakeQueen: [
    "I'll hold on to Her Majesty. For safekeeping.",
    "You weren't using the queen, were you?",
    "That's the big one. Sorry, friend.",
  ],
  iCheck: [
    "Check. Mind your king.",
    "Check. No rush, think it through.",
    "Check. Just saying hello.",
    "That's check. He looks nervous.",
  ],
  youCheck: [
    "Oh, we're doing that now?",
    "Check on me? Bold.",
    "All right, all right, I'm moving.",
    "He's fine. He's fine. Is he fine?",
  ],
  iCastle: ["Tucking the king in for the night.", "Castled. Now I can relax. A little."],
  youCastle: ["Smart. Get that king somewhere quiet.", "Castling. Somebody's read a book."],
  iPromote: ["And the little pawn that could.", "All that walking paid off.", "Promotion. My pawn's mother would be proud."],
  youPromote: ["A promotion. Great. Just what I needed.", "Look at that pawn, all grown up.", "It walked the whole board. I'll allow it."],
  idle: [
    "Quiet out here today.",
    "You hear that? That's the sound of me thinking.",
    "My knees say rain. My rook says otherwise.",
    "I once played a pelican. It took my bishop. Long story.",
    "No hurry. Good moves keep.",
    "The trick is the middle squares. Everybody forgets the middle.",
    "Knights before bishops. Or the other way. I always forget.",
    "You're doing fine. Don't tell anybody I said so.",
    "This is the good part, where nobody knows who's winning.",
    "I'd offer you a sandwich but I ate it.",
  ],
  win: [
    "That's mate. Good game. Go again?",
    "Checkmate. You made me work for it.",
    "Checkmate. Same time tomorrow?",
  ],
  lose: [
    "Well, look at that. You got me. Good game.",
    "Checkmate. I'm telling everybody you got lucky.",
    "That's mate. I'm proud and annoyed in equal parts.",
  ],
  draw: ["A draw. We'll call it even, for today.", "Nobody wins, nobody buys lunch."],
  hint: [
    "Free advice: look at the squares I lit up.",
    "If I were you, and I'm not, I'd go there.",
    "I shouldn't be helping. Green squares.",
  ],
  back: ["Sure, take it back. I didn't see anything.", "Do-over. I won't tell.", "We all get one. Or several."],
} as const;
export type DukeMoment = keyof typeof DUKE;
