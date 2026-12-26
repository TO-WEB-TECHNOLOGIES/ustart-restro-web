/**
 * Partners only need the part after the date: "OD26360KQM4821" -> "#KQM4821".
 * Orders before 2026-12-26 have a 6-digit date: "OD261222JFZ0TV" -> "#JFZ0TV". The 8th character tells them
 * apart (a digit in old IDs, a letter in new ones); the length is the same.
 */
export const shortOrderId = (id: string) => `#${id.length > 8 ? id.slice(/\d/.test(id[7]) ? 8 : 7) : id}`;

/** Day and time of an order event, e.g. "22 Dec, 07:52 pm". */
export const formatOrderTime = (ms: number, language: string) =>
    new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
        .format(ms);
