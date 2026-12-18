// ===== QUOTES =====
// Quote of the day = one quote per calendar day, in order, so nothing repeats until the whole list has been shown.
// To extend the cycle, append more entries (aim for 365+ for a full year without a repeat).
const QUOTES = [
  { t: 'Egypt is the gift of the Nile.', a: 'Herodotus, The Histories' },
  { t: 'Of all human sorrows, the bitterest is to know so much and control so little.', a: 'Herodotus, The Histories' },
  { t: 'The whole earth is the tomb of famous men.', a: "Thucydides, Pericles' Funeral Oration" },
  { t: 'The secret of happiness is freedom, and the secret of freedom is courage.', a: 'Thucydides' },
  { t: 'To be ignorant of what happened before you were born is to remain always a child.', a: 'Cicero' },
  { t: 'Those who cannot remember the past are condemned to repeat it.', a: 'George Santayana' },
  { t: "The past is never dead. It's not even past.", a: 'William Faulkner' },
  { t: 'Look back over the past, with its changing empires that rose and fell, and you can foresee the future too.', a: 'Marcus Aurelius, Meditations' },
  { t: 'History is the essence of innumerable biographies.', a: 'Thomas Carlyle' },
  { t: 'There is properly no history; only biography.', a: 'Ralph Waldo Emerson' },
  { t: 'Travel is fatal to prejudice, bigotry, and narrow-mindedness.', a: 'Mark Twain, The Innocents Abroad' },
  { t: 'Who controls the past controls the future.', a: 'George Orwell, Nineteen Eighty-Four' },
  { t: 'They make a desert and call it peace.', a: 'Tacitus, Agricola' },
  { t: 'History, despite its wrenching pain, cannot be unlived, but if faced with courage, need not be lived again.', a: 'Maya Angelou' },
  { t: 'History is a continuous process of interaction between the historian and his facts, an unending dialogue between the present and the past.', a: 'E. H. Carr, What Is History?' },
  { t: 'A journey of a thousand miles begins with a single step.', a: 'Lao Tzu, Tao Te Ching' },
  { t: 'What is history but a fable agreed upon?', a: 'Attributed to Napoleon Bonaparte' },
  { t: 'History is not the past. It is the present.', a: 'James Baldwin' },
  { t: 'Herodotus here presents his inquiries, so that the deeds of men may not fade with time.', a: 'Herodotus, The Histories (opening, paraphrased)' },
  // Herodotus, the namesake. "Histories" (historiai) first meant "inquiries".
  { t: 'In peace, sons bury their fathers; in war, fathers bury their sons.', a: 'Herodotus, The Histories (Croesus to Cyrus)' },
  { t: 'Circumstances rule men; men do not rule circumstances.', a: 'Herodotus, The Histories' },
  { t: 'Haste in every business brings failures.', a: 'Herodotus, The Histories' },
  { t: 'Custom is king of all.', a: 'Herodotus, quoting Pindar, The Histories' },
  // AP World History: Modern primary sources, tagged by course unit (u).
  { t: 'The past resembles the future more than one drop of water resembles another.', a: 'Ibn Khaldun, Muqaddimah, 1377', u: 1 },
  { t: 'I have not told half of what I saw.', a: 'Attributed to Marco Polo', u: 2 },
  { t: 'We have traversed more than one hundred thousand li of immense water spaces.', a: 'Zheng He, Liujiagang inscription, 1431', u: 2 },
  { t: 'It is much safer to be feared than loved, if one of the two must be lacking.', a: 'Niccolo Machiavelli, The Prince, 1513', u: 3 },
  { t: 'We come in search of Christians and spices.', a: 'A sailor of Vasco da Gama, Calicut, 1498', u: 4 },
  { t: 'Our Celestial Empire possesses all things in prolific abundance and lacks no product within its own borders.', a: 'Qianlong Emperor, letter to George III, 1793', u: 4 },
  { t: 'Men are born and remain free and equal in rights.', a: 'Declaration of the Rights of Man and of the Citizen, 1789', u: 5 },
  { t: 'Woman is born free and remains equal to man in rights.', a: 'Olympe de Gouges, Declaration of the Rights of Woman, 1791', u: 5 },
  { t: 'In overthrowing me, you have cut down in Saint-Domingue only the trunk of the tree of liberty. It will spring up again by the roots, for they are numerous and deep.', a: 'Toussaint Louverture, 1802', u: 5 },
  { t: 'Knowledge shall be sought throughout the world so as to strengthen the foundations of imperial rule.', a: 'Charter Oath of the Meiji Restoration, 1868', u: 5 },
  { t: 'It is not from the benevolence of the butcher, the brewer, or the baker that we expect our dinner, but from their regard to their own interest.', a: 'Adam Smith, The Wealth of Nations, 1776', u: 6 },
  { t: 'The history of all hitherto existing society is the history of class struggles.', a: 'Karl Marx and Friedrich Engels, The Communist Manifesto, 1848', u: 6 },
  { t: 'Let us ask, where is your conscience?', a: 'Lin Zexu, letter to Queen Victoria, 1839', u: 6 },
  { t: 'A revolution is not a dinner party.', a: 'Mao Zedong, 1927', u: 7 },
  { t: 'Peace at home, peace in the world.', a: 'Mustafa Kemal Ataturk', u: 7 },
  { t: 'From Stettin in the Baltic to Trieste in the Adriatic, an iron curtain has descended across the Continent.', a: 'Winston Churchill, Fulton, Missouri, 1946', u: 8 },
  { t: 'At the stroke of the midnight hour, when the world sleeps, India will awake to life and freedom.', a: 'Jawaharlal Nehru, "Tryst with Destiny," 1947', u: 8 },
  { t: 'We face neither East nor West; we face forward.', a: 'Kwame Nkrumah, 1960', u: 8 },
  { t: 'The world is flat.', a: 'Thomas Friedman, 2005, on globalization', u: 9 }
];
// AP World History: Modern course units, for the quote captions.
const AP_UNITS = { 1: 'The Global Tapestry', 2: 'Networks of Exchange', 3: 'Land-Based Empires', 4: 'Transoceanic Interconnections', 5: 'Revolutions', 6: 'Consequences of Industrialization', 7: 'Global Conflict', 8: 'Cold War and Decolonization', 9: 'Globalization' };
const quoteUnit = q => (q && q.u ? `AP World Unit ${q.u}: ${AP_UNITS[q.u]}` : '');
const quoteOfDay = () => QUOTES[Math.floor((Date.now() - new Date(2026, 0, 1)) / 864e5 + 100000) % QUOTES.length];
const quoteLine = () => { const q = quoteOfDay(); return `\u201c${q.t}\u201d \u2014 ${q.a}`; };
