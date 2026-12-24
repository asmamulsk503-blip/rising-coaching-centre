export type AttendanceLang = 'en' | 'bn';

export interface AttendanceCopy {
  pageTitle: string;
  pageSubtitleAdmin: string;
  pageSubtitleTeacher: string;
  tabStudents: string;
  tabTeachers: string;
  dateLabel: string;
  prevDay: string;
  nextDay: string;
  todayBtn: string;
  searchPlaceholderStudent: string;
  searchPlaceholderTeacher: string;
  searchLabel: string;
  batchLabel: string;
  allBatches: string;
  summaryTotal: string;
  summaryPresent: string;
  summaryAbsent: string;
  summaryLate: string;
  summaryUnmarked: string;
  markAllPresent: string;
  saveAttendance: string;
  saving: string;
  unsavedChanges: (count: number) => string;
  allSynced: string;
  statusPresent: string;
  statusAbsent: string;
  statusLate: string;
  statusNotMarked: string;
  markedBy: string;
  loading: string;
  emptyStudents: string;
  emptyTeachers: string;
  emptyFiltered: string;
  saveSuccess: (count: number, date: string) => string;
  nothingToSave: string;
  saveError: string;
  loadError: string;
  generalBatch: string;
  allBranches: string;
  langToggleLabel: string;
}

export const ATTENDANCE_COPY: Record<AttendanceLang, AttendanceCopy> = {
  en: {
    pageTitle: 'Attendance',
    pageSubtitleAdmin: 'Mark and review daily attendance for students and teachers.',
    pageSubtitleTeacher: 'Mark and review daily student attendance for your branch.',
    tabStudents: 'Student Attendance',
    tabTeachers: 'Teacher Attendance',
    dateLabel: 'Attendance Date',
    prevDay: 'Previous day',
    nextDay: 'Next day',
    todayBtn: 'Today',
    searchPlaceholderStudent: 'Search student by name or ID…',
    searchPlaceholderTeacher: 'Search teacher by name or ID…',
    searchLabel: 'Search attendance list',
    batchLabel: 'Class / Batch',
    allBatches: 'All Classes / Batches',
    summaryTotal: 'Total',
    summaryPresent: 'Present',
    summaryAbsent: 'Absent',
    summaryLate: 'Late',
    summaryUnmarked: 'Unmarked',
    markAllPresent: 'Mark All Present',
    saveAttendance: 'Save Attendance',
    saving: 'Saving…',
    unsavedChanges: (count) => `${count} unsaved change${count === 1 ? '' : 's'}`,
    allSynced: 'All saved',
    statusPresent: 'Present',
    statusAbsent: 'Absent',
    statusLate: 'Late',
    statusNotMarked: 'Not marked',
    markedBy: 'Marked by',
    loading: 'Loading attendance records…',
    emptyStudents: 'No active students found. Add students first to take attendance.',
    emptyTeachers: 'No active teachers found. Add teachers first to take attendance.',
    emptyFiltered: 'No people match your current search or class/batch filter.',
    saveSuccess: (count, date) => `Saved ${count} attendance record${count === 1 ? '' : 's'} for ${date}`,
    nothingToSave: 'Mark at least one status or make a change before saving.',
    saveError: 'Unable to save attendance. Please try again.',
    loadError: 'Unable to load attendance records.',
    generalBatch: 'General Batch',
    allBranches: 'All Branches',
    langToggleLabel: 'Language'
  },
  bn: {
    pageTitle: 'উপস্থিতি',
    pageSubtitleAdmin: 'শিক্ষার্থী ও শিক্ষকদের দৈনিক উপস্থিতি নিন এবং পর্যালোচনা করুন।',
    pageSubtitleTeacher: 'আপনার শাখার শিক্ষার্থীদের দৈনিক উপস্থিতি নিন এবং দেখুন।',
    tabStudents: 'শিক্ষার্থীদের উপস্থিতি',
    tabTeachers: 'শিক্ষকদের উপস্থিতি',
    dateLabel: 'তারিখ নির্বাচন করুন',
    prevDay: 'আগের দিন',
    nextDay: 'পরের দিন',
    todayBtn: 'আজ',
    searchPlaceholderStudent: 'নাম বা আইডি দিয়ে শিক্ষার্থী খুঁজুন…',
    searchPlaceholderTeacher: 'নাম বা আইডি দিয়ে শিক্ষক খুঁজুন…',
    searchLabel: 'উপস্থিতি তালিকা খুঁজুন',
    batchLabel: 'শ্রেণি / ব্যাচ',
    allBatches: 'সকল শ্রেণি / ব্যাচ',
    summaryTotal: 'মোট',
    summaryPresent: 'উপস্থিত',
    summaryAbsent: 'অনুপস্থিত',
    summaryLate: 'দেরি',
    summaryUnmarked: 'বাকি',
    markAllPresent: 'সকলকে উপস্থিত করুন',
    saveAttendance: 'উপস্থিতি সংরক্ষণ করুন',
    saving: 'সংরক্ষণ হচ্ছে…',
    unsavedChanges: (count) => `${count}টি অসংরক্ষিত পরিবর্তন`,
    allSynced: 'সংরক্ষিত',
    statusPresent: 'উপস্থিত',
    statusAbsent: 'অনুপস্থিত',
    statusLate: 'দেরি',
    statusNotMarked: 'চিহ্নিত নয়',
    markedBy: 'চিহ্নিত করেছেন',
    loading: 'উপস্থিতির তথ্য লোড হচ্ছে…',
    emptyStudents: 'কোনো সক্রিয় শিক্ষার্থী পাওয়া যায়নি। আগে শিক্ষার্থী যুক্ত করুন।',
    emptyTeachers: 'কোনো সক্রিয় শিক্ষক পাওয়া যায়নি। আগে শিক্ষক যুক্ত করুন।',
    emptyFiltered: 'আপনার খোঁজা বা ব্যাচ ফিল্টারের সাথে কোনো রেকর্ড মেলেনি।',
    saveSuccess: (count, date) => `${date} তারিখের ${count}টি উপস্থিতি সংরক্ষিত হয়েছে`,
    nothingToSave: 'সংরক্ষণ করার আগে অন্তত একটি উপস্থিতি চিহ্নিত করুন।',
    saveError: 'উপস্থিতি সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।',
    loadError: 'উপস্থিতির তথ্য লোড করা যায়নি।',
    generalBatch: 'সাধারণ ব্যাচ',
    allBranches: 'সকল শাখা',
    langToggleLabel: 'ভাষা'
  }
};
