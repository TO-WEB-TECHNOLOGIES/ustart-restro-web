/** Order IDs are "OD" + yyMMdd + 6 random characters; partners only need the last part, e.g. "#JFZ0TV". */
export const shortOrderId = (id: string) => `#${id.length > 8 ? id.slice(8) : id}`;

/** Day and time of an order event, e.g. "22 Dec, 07:52 pm". */
export const formatOrderTime = (ms: number, language: string) =>
    new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
        .format(ms);
