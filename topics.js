// Topic packs. Each word is "Word|Hint" — the hint is what the imposter sees.
// Keep hints vague: related enough to help the imposter blend in, not enough to give it away.
// Add your own categories or words freely; the id (object key) must be unique.

const RAW = {
  hardware: {
    name: 'IT Hardware', emoji: '💻',
    words: [
      'Laptop|Bag', 'Docking station|Desk', 'Server rack|Cabinet', 'UPS|Power cut',
      'Network switch|Blinking lights', 'Wi-Fi access point|Ceiling', 'SSD|Speed', 'RAM|Upgrade',
      'Graphics card|Gaming', 'Monitor stand|Posture', 'Thin client|Small box', 'Firewall|Security',
      'Toner cartridge|Refill', 'Barcode scanner|Retail', 'Rugged tablet|Field work', 'Headset|Calls',
    ],
  },
  lifecycle: {
    name: 'IT Lifecycle', emoji: '♻️',
    words: [
      'Asset tagging|Sticker', 'Data wiping|Clean slate', 'Hard drive shredding|Destruction',
      'Refurbishment|Second life', 'E-waste recycling|Environment', 'Device imaging|Setup',
      'Warranty claim|Paperwork', 'Device leasing|Monthly', 'Procurement|Purchase order',
      'Buyback|Trade-in', 'Chain of custody|Tracking', 'Inventory audit|Counting',
      'New-hire laptop|First day', 'Certificate of destruction|Proof', 'Spare parts|Repair',
    ],
  },
  office: {
    name: 'Office Life', emoji: '🏢',
    words: [
      'Monday meeting|Weekly', 'Coffee machine|Morning', 'Payday|End of month', 'Team building|Outdoors',
      'Out-of-office reply|Holiday', 'Reply-all email|Mistake', 'Printer jam|Frustration',
      'Lunch order|Hungry', 'Whiteboard|Markers', 'Annual leave|Rest', 'Performance review|Feedback',
      'Office birthday cake|Celebration', 'Parking spot|Morning rush', 'Sales target|Numbers',
      'Client visit|Guests',
    ],
  },
  kenya: {
    name: 'Kenya Life', emoji: '🇰🇪',
    words: [
      'Matatu|Music', 'Boda boda|Helmet', 'Nyama choma|Weekend', 'Ugali|Staple', 'Chapati|Round',
      'Mandazi|Snack', 'M-Pesa|Phone', 'Sukuma wiki|Green', 'Mutura|Street', 'Githeri|Mix',
      'Nairobi traffic|Waiting', 'Maasai Mara|Migration', 'Mount Kenya|Climb', 'Diani Beach|Holiday',
      'Harambee|Together', 'Jua kali|Hustle',
    ],
  },
  tech: {
    name: 'Tech & Internet', emoji: '📱',
    words: [
      'WhatsApp group|Notifications', 'Wi-Fi password|Guest', 'Password reset|Forgot', 'Zoom call|Mute',
      'Phishing email|Suspicious', 'Software update|Restart', 'Bluetooth|Pairing', 'QR code|Scan',
      'Captcha|Robot', 'Dark mode|Night', 'Cloud backup|Safe', 'Two-factor code|SMS',
      'Screenshot|Proof', 'Phone charger|Battery', 'Spam folder|Junk',
    ],
  },
  food: {
    name: 'Food & Drink', emoji: '🍕',
    words: [
      'Pizza|Slice', 'Samosa|Triangle', 'Pilau|Spices', 'Burger|Bun', 'Ice cream|Cold',
      'Avocado|Green', 'Mango|Season', 'Pancakes|Breakfast', 'Soda|Fizzy', 'Popcorn|Movie',
      'Chocolate|Sweet', 'Coffee|Beans', 'Barbecue|Smoke', 'Fries|Salt', 'Sushi|Raw',
    ],
  },
  sports: {
    name: 'Sports', emoji: '⚽',
    words: [
      'Football|Stadium', 'Penalty kick|Pressure', 'Marathon|Distance', 'Rugby sevens|Fast',
      'Safari Rally|Dust', 'Basketball|Hoop', 'Tennis|Net', 'Boxing|Gloves', 'Swimming|Lanes',
      'Referee|Whistle', 'Gym|Sweat', 'Golf|Quiet', 'Cycling|Wheels', 'Chess|Strategy', 'Darts|Pub',
    ],
  },
  movies: {
    name: 'Movies & TV', emoji: '🎬',
    words: [
      'Superhero|Cape', 'Horror film|Scream', 'Cartoon|Kids', 'Soap opera|Drama',
      'Netflix binge|Weekend', 'Cinema|Dark room', 'Remote control|Couch', 'Sequel|Again',
      'Plot twist|Surprise', 'Red carpet|Fame', 'Subtitles|Reading', 'Zombie|Slow',
      'Documentary|Facts', 'Reality show|Cameras', 'Trailer|Preview',
    ],
  },
  safari: {
    name: 'Animals & Safari', emoji: '🦁',
    words: [
      'Lion|Pride', 'Elephant|Memory', 'Giraffe|Tall', 'Zebra|Pattern', 'Rhino|Horn',
      'Cheetah|Fast', 'Hippo|River', 'Flamingo|Pink', 'Hyena|Laugh', 'Crocodile|Teeth',
      'Monkey|Trees', 'Ostrich|Eggs', 'Buffalo|Herd', 'Camel|Desert', 'Chameleon|Colours',
    ],
  },
  travel: {
    name: 'Travel & Places', emoji: '✈️',
    words: [
      'Airport|Departure', 'Hotel|Check-in', 'Passport|Stamp', 'Beach|Sand', 'Road trip|Snacks',
      'Camping|Tent', 'Train|Tracks', 'Museum|History', 'Island|Water', 'Mountain|Altitude',
      'Market|Bargain', 'Lighthouse|Coast', 'Hospital|Waiting room', 'Library|Quiet', 'Wedding|Vows',
    ],
  },
  music: {
    name: 'Music & Party', emoji: '🎤',
    words: [
      'Karaoke|Microphone', 'DJ|Decks', 'Guitar|Strings', 'Drums|Rhythm', 'Concert|Crowd',
      'Birthday party|Candles', 'Dance floor|Moves', 'Playlist|Shuffle', 'Headphones|Ears',
      'Choir|Voices', 'Saxophone|Jazz', 'Radio|Station', 'Festival|Weekend', 'Piano|Keys',
      'Fireworks|New Year',
    ],
  },
  home: {
    name: 'Around the House', emoji: '🏠',
    words: [
      'Fridge|Kitchen', 'Microwave|Heat', 'Mosquito net|Night', 'Sofa|Living room',
      'Iron box|Creases', 'Broom|Dust', 'Toothbrush|Morning', 'Umbrella|Rain', 'Mirror|Reflection',
      'Alarm clock|Wake', 'Candle|Light', 'Pillow|Sleep', 'Washing machine|Spin',
      'Gas cylinder|Cooking', 'Water tank|Roof',
    ],
  },
};

const CATEGORIES = {};
for (const [id, c] of Object.entries(RAW)) {
  CATEGORIES[id] = {
    name: c.name,
    emoji: c.emoji,
    words: c.words.map((s) => {
      const [word, hint] = s.split('|');
      return { word: word.trim(), hint: (hint || c.name).trim() };
    }),
  };
}

module.exports = { CATEGORIES };
