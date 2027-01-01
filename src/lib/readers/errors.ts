/** Why a file could not be read, in words for the user. */
const MESSAGES = {
  damaged: "We could not open this file. It may be damaged. Open it on your computer, save it again, then try the new file.",
  password: "This file is locked with a password. Save a copy without the password, then try again.",
  "old-word": "This is an old Word file (.doc). Open it in Word, save it as .docx, then try again.",
  "wrong-type": "This is not a Word or PDF file. Please choose a .docx or .pdf file.",
  scanned: "This PDF is a picture of a page, so there is no text to read. Please use the Word file.",
  empty: "We could not find any text in this file.",
  "too-big": "This file is over 100 MB. Save a copy with smaller pictures, then try again.",
  unreadable: "Your browser could not open this file. If it is open in another program, close it there, then try again.",
} as const;

export class ReadError extends Error {
  /** `cause` keeps the real error, so a mistake of ours is not hidden behind "damaged". */
  constructor(readonly code: keyof typeof MESSAGES, cause?: unknown) {
    super(MESSAGES[code], { cause });
    this.name = "ReadError";
  }
}
