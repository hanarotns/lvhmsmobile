import { getLanguage, trMsg, useLanguageVersion } from '@/src/i18n';
import React from 'react';
import { Calendar, LocaleConfig, type CalendarProps } from 'react-native-calendars';

for (const [language, locale] of [['KO', 'ko-KR'], ['EN', 'en-US']]) {
  const monthDates = Array.from({ length: 12 }, (_, month) =>
    new Date(Date.UTC(2024, month, 1)),
  );
  const dayDates = Array.from({ length: 7 }, (_, day) =>
    new Date(Date.UTC(2024, 0, 7 + day)),
  );
  const format = (options: Intl.DateTimeFormatOptions, dates: Date[]) => {
    const formatter = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    return dates.map(date => formatter.format(date));
  };
  LocaleConfig.locales[`MOBILE_${language}`] = {
    monthNames: format({ month: 'long' }, monthDates),
    monthNamesShort: format({ month: 'short' }, monthDates),
    dayNames: format({ weekday: 'long' }, dayDates),
    dayNamesShort: format({ weekday: 'short' }, dayDates),
    today: '',
  };
}

export default function LVCalendar(props: CalendarProps) {
  useLanguageVersion();
  const locale = `MOBILE_${getLanguage()}`;
  LocaleConfig.locales[locale].today = trMsg('MOBILE_000617', '오늘');
  LocaleConfig.defaultLocale = locale;
  return <Calendar {...props} key={locale} />;
}
