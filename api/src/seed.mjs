import { privacy, terms } from './legal.mjs';

// First content for an empty database. After that, admins own the content:
// nothing here is ever written over what they have saved.
const P = (type, price, seats) => ({ type, price, seats });
const std = [P('general', 500, 50), P('general', 300, 300), P('general', 100, 200)];
const show = (id, titleBn, titleEn, groupBn, groupEn, startsAt, extra = {}) => ({
  id, year: '2027', titleBn, titleEn, groupBn, groupEn, startsAt: `2027-01-${startsAt}:00+05:30`,
  poster: `/assets/posters/${id}.jpg`, trailer: '', noteBn: '', noteEn: '', prices: std, ...extra,
});

export const seed = {
  settings: { requestsOpen: true, bookingOpen: false, visitorBase: 463,
    posts: ['president', 'vicePresident', 'secretary', 'jointSecretary', 'treasurer', 'member'].map((id) => ({ id })) },
  years: ['2027', '2026', '2025', '2024'].map((year) => ({ year, aboutBn: '', aboutEn: '', published: true })),
  pages: {
    home: { editionBn: 'চতুর্থ বর্ষ', editionEn: 'Fourth year', datesBn: '৯ – ১২ জানুয়ারি ২০২৭', datesEn: '9 – 12 January 2027',
      venueBn: 'শীতলা টকিজ, শ্যামপুর, হাওড়া', venueEn: 'Shitala Talkies, Shyampur, Howrah',
      sponsorBn: 'সেবাব্রত হাসপাতাল ও ইনস্টিটিউট অফ নার্সিং', sponsorEn: 'Sebabrata Hospital & Institute of Nursing',
      sponsorAddressBn: 'বাজারপাড়া, উলুবেড়িয়া, হাওড়া (বন্ধন ব্যাঙ্ক বিল্ডিং)', sponsorAddressEn: 'Bazarpara, Uluberia, Howrah (Bandhan Bank Building)' },
    contact: {}, support: {}, about: {}, vision: {}, privacy, terms,
  },
  shows: [
    show('othocho-manush', 'অথচ মানুষ', 'Othocho Manush', 'উঠোন', 'Uthon', '09T17:30'),
    show('gourer-kabach', 'গৌরের কবচ', 'Gourer Kabach', 'সংস্তব', 'Sangstab', '10T13:30'),
    show('je-janlagulor-akash-chhilo', 'যে জানলাগুলোর আকাশ ছিল', 'Je Janlagulor Akash Chhilo', 'ইচ্ছেমতো', 'Ichchhemoto', '10T17:30'),
    show('inochi', 'ইনোচি', 'Inochi', 'গোবরডাঙা রূপান্তর', 'Gobardanga Rupantar', '11T13:30', {
      noteBn: 'বিশেষভাবে স্কুল পড়ুয়া ছাত্র-ছাত্রীদের জন্য', noteEn: 'Specially for school students',
      prices: [P('student', 100, 400), P('guardian', 50, 200)] }),
    show('binodini-opera', 'বিনোদিনী অপেরা', 'Binodini Opera', 'অপরাজিত', 'Aparajito', '11T17:30'),
    show('aranyak', 'আরণ্যক', 'Aranyak', 'চাকদহ নাট্যজন', 'Chakdaha Natyajan', '12T11:30'),
    show('panchajanya', 'পাঞ্চজন্য', 'Panchajanya', 'নান্দীকার', 'Nandikar', '12T18:00'),
  ],
};
