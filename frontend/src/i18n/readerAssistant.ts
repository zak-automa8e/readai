import { defineCopy } from "./define";
import { num } from "./format";

const n = (value: number) => num(value, "ar");

/** The assistant pane: tabs, selection popover, Explain, Chat, Notes, and the shared conversation's messages. */
export const READER_ASSISTANT = defineCopy({
  tabs: { chat: "Chat", notes: "Notes", explain: "Explain" },
  collapse: "Collapse assistant",
  selection: { label: "Selected text", explain: "Explain", saveNote: "Save note", saveAsNote: "Save as note" },
  explain: {
    empty: "Select text on the page to explain it.",
    page: (page: number) => `Page ${page}`,
    group: "Ask about this passage",
    actions: { explain: "Explain", summarise: "Summarise", define: "Define", translate: "Translate" },
    /** The prompt sent into the book's conversation; it also shows in Chat as the reader's message. */
    prompts: {
      explain: (page: number, passage: string) => `Explain this passage from page ${page}:\n\n${passage}\n\nReply in English.`,
      summarise: (page: number, passage: string) => `Summarise this passage from page ${page} in a few sentences:\n\n${passage}\n\nReply in English.`,
      define: (page: number, passage: string) => `Define the key terms and names in this passage from page ${page}:\n\n${passage}\n\nReply in English.`,
      translate: (page: number, passage: string) => `Translate this passage from page ${page} into English if it is in Arabic, or into Arabic otherwise:\n\n${passage}`,
    },
    uploadFailed: "The book could not be prepared for chat: ",
    preparing: "Preparing the book for chat...", thinking: "Thinking...",
    noAnswer: "No answer this time. Try again, or ask in Chat.",
    inHistory: "Also in Chat history", saved: "Saved", saveAsNote: "Save as note",
  },
  chat: {
    saveAsNote: "Save as note", send: "Send",
    noBook: "Open a book to start chatting...", preparingBook: "Preparing your book...",
    ask: "Ask a question about this book...", retrying: "Retrying book upload...",
    preparingChat: "Preparing the book for chat...",
  },
  notes: {
    noBook: "Select a book to start adding notes.", title: "Your Notes", add: "Add Note",
    newTitle: "Add New Note", placeholder: "Type your note here...", save: "Save Note",
    loading: "Loading your notes...",
    empty: 'No notes yet. Click the "Add Note" button to create your first note.',
    page: (page: number) => `Page ${page}`, delete: "Delete note",
  },
  conversation: {
    selectBook: "Select a book from your library to start a conversation.",
    noPdf: "This book has no PDF. Please re-upload the book.",
    uploadFailed: "Upload failed", prepareFailed: "Failed to prepare the document for chat",
    couldNotPrepare: (title: string) => `I couldn't prepare "${title}" for chat. Please try again.`,
    unavailable: "Chat unavailable", initFailed: "Failed to initialize chat",
    welcome: (title: string) => `Hi! Ask me anything about "${title}".`,
    noBookTitle: "No book selected", noBookBody: "Please open a book from your library to ask questions.",
    notReadyTitle: "Session not ready", notReadyBody: "Please wait while we prepare the chat session.",
    docTitle: "Document not ready", docBody: "Please wait for the book to finish uploading before asking questions.",
    sorry: (reason: string) => `Sorry, I encountered an error: ${reason}`, noResponse: "Failed to get a response",
    dailyLimit: "You've used today's questions for your plan. You can ask again after midnight UTC.",
  },
  simple: {
    back: "Back to Library", noPdf: "No PDF available", selectBook: "Please select a book to read",
    viewer: (title: string) => `PDF Viewer - ${title}`,
    unsupported: "Your browser doesn't support inline PDF viewing.", openTab: "Open PDF in New Tab",
  },
  noteToasts: {
    saved: "Note saved", savedBody: "Your note has been added to this book.",
    updated: "Note updated", updatedBody: "Your note changes have been saved.",
    deleted: "Note deleted", deletedBody: "The note has been removed.",
    loadFailed: "Failed to load notes", createFailed: "Failed to create note",
    updateFailed: "Failed to update note", deleteFailed: "Failed to delete note",
  },
})({
  tabs: { chat: "المحادثة", notes: "الملاحظات", explain: "الشرح" },
  collapse: "طيّ المساعد",
  selection: { label: "النص المحدد", explain: "شرح", saveNote: "حفظ ملاحظة", saveAsNote: "حفظ كملاحظة" },
  explain: {
    empty: "حدّد نصًا في الصفحة ليُشرح لك.",
    page: (page: number) => `الصفحة ${n(page)}`,
    group: "اسأل عن هذا المقطع",
    actions: { explain: "شرح", summarise: "تلخيص", define: "تعريف", translate: "ترجمة" },
    prompts: {
      explain: (page: number, passage: string) => `اشرح هذا المقطع من الصفحة ${n(page)}:\n\n${passage}\n\nأجب بالعربية.`,
      summarise: (page: number, passage: string) => `لخّص هذا المقطع من الصفحة ${n(page)} في بضع جمل:\n\n${passage}\n\nأجب بالعربية.`,
      define: (page: number, passage: string) => `عرّف المصطلحات والأسماء المهمة في هذا المقطع من الصفحة ${n(page)}:\n\n${passage}\n\nأجب بالعربية.`,
      translate: (page: number, passage: string) => `ترجم هذا المقطع من الصفحة ${n(page)} إلى الإنجليزية إن كان بالعربية، وإلى العربية إن كان بغيرها:\n\n${passage}`,
    },
    uploadFailed: "تعذّر تجهيز الكتاب للمحادثة: ",
    preparing: "جارٍ تجهيز الكتاب للمحادثة...", thinking: "جارٍ التفكير...",
    noAnswer: "لم تصل إجابة هذه المرة. حاول مجددًا أو اسأل في المحادثة.",
    inHistory: "موجود أيضًا في سجل المحادثة", saved: "تم الحفظ", saveAsNote: "حفظ كملاحظة",
  },
  chat: {
    saveAsNote: "حفظ كملاحظة", send: "إرسال",
    noBook: "افتح كتابًا لتبدأ المحادثة...", preparingBook: "جارٍ تجهيز كتابك...",
    ask: "اسأل عن هذا الكتاب...", retrying: "جارٍ إعادة رفع الكتاب...",
    preparingChat: "جارٍ تجهيز الكتاب للمحادثة...",
  },
  notes: {
    noBook: "اختر كتابًا لتبدأ بإضافة الملاحظات.", title: "ملاحظاتك", add: "إضافة ملاحظة",
    newTitle: "ملاحظة جديدة", placeholder: "اكتب ملاحظتك هنا...", save: "حفظ الملاحظة",
    loading: "جارٍ تحميل ملاحظاتك...",
    empty: "لا توجد ملاحظات بعد. اضغط «إضافة ملاحظة» لإنشاء أول ملاحظة.",
    page: (page: number) => `الصفحة ${n(page)}`, delete: "حذف الملاحظة",
  },
  conversation: {
    selectBook: "اختر كتابًا من مكتبتك لتبدأ المحادثة.",
    noPdf: "ليس لهذا الكتاب ملف PDF. أعد رفع الكتاب من فضلك.",
    uploadFailed: "تعذّر الرفع", prepareFailed: "تعذّر تجهيز المستند للمحادثة",
    couldNotPrepare: (title: string) => `تعذّر عليّ تجهيز «${title}» للمحادثة. حاول مجددًا.`,
    unavailable: "المحادثة غير متاحة", initFailed: "تعذّر بدء المحادثة",
    welcome: (title: string) => `أهلًا! اسألني عمّا تشاء عن «${title}».`,
    noBookTitle: "لم يُختر كتاب", noBookBody: "افتح كتابًا من مكتبتك لتتمكن من السؤال.",
    notReadyTitle: "الجلسة غير جاهزة", notReadyBody: "انتظر قليلًا ريثما نجهّز جلسة المحادثة.",
    docTitle: "الكتاب غير جاهز", docBody: "انتظر حتى يكتمل رفع الكتاب قبل أن تسأل.",
    sorry: (reason: string) => `عذرًا، حدث خطأ: ${reason}`, noResponse: "تعذّر الحصول على إجابة",
    dailyLimit: "استنفدت أسئلة اليوم المتاحة في خطتك. يمكنك السؤال مجددًا بعد منتصف الليل بالتوقيت العالمي (UTC).",
  },
  simple: {
    back: "العودة إلى المكتبة", noPdf: "لا يوجد ملف PDF", selectBook: "اختر كتابًا لتقرأه",
    viewer: (title: string) => `عارض PDF - ${title}`,
    unsupported: "متصفحك لا يدعم عرض ملفات PDF داخل الصفحة.", openTab: "فتح PDF في علامة تبويب جديدة",
  },
  noteToasts: {
    saved: "حُفظت الملاحظة", savedBody: "أُضيفت ملاحظتك إلى هذا الكتاب.",
    updated: "حُدّثت الملاحظة", updatedBody: "حُفظت تعديلات ملاحظتك.",
    deleted: "حُذفت الملاحظة", deletedBody: "أُزيلت الملاحظة.",
    loadFailed: "تعذّر تحميل الملاحظات", createFailed: "تعذّر إنشاء الملاحظة",
    updateFailed: "تعذّر تحديث الملاحظة", deleteFailed: "تعذّر حذف الملاحظة",
  },
});
