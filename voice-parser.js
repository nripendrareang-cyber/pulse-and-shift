/**
 * Pulse & Shift — Voice-to-Task Capture & Smart Auto-Router
 * Uses native Web Speech API (SpeechRecognition / webkitSpeechRecognition)
 * with keyword routing for Office, Vehicle/Commute, and Personal tasks.
 */

(function (global) {
  'use strict';

  const KEYWORDS = {
    office: [
      'staff', 'clinic', 'hospital', 'sdh', 'phc', 'lab', 'reagent', 'reagents',
      'oxygen', 'cylinder', 'duty', 'patient', 'patients', 'report', 'admin',
      'doctor', 'nurse', 'sister', 'ward', 'xray', 'x-ray', 'usg', 'ultrasound',
      'vaccine', 'cold chain', 'ilr', 'stock', 'medicine', 'pharmacy', 'nqas',
      'roster', 'shift', 'ot', 'emergency', 'opd', 'ipd', 'blood', 'generator',
      'power backup', 'bio medical', 'biomedical', 'bmw', 'meeting', 'audit',
      'indent', 'dispatch', 'clerk', 'mow', 'mo', 'supervisor'
    ],
    vehicle: [
      'fuel', 'cng', 'petrol', 'diesel', 'car', 'scooter', 'bike', 'activa',
      'odometer', 'odo', 'km', 'kilometer', 'kilometre', 'service', 'servicing',
      'tire', 'tyre', 'puncture', 'commute', 'drive', 'trip', 'round trip',
      'mileage', 'refill', 'tank', 'oil change', 'brake', 'insurance', 'puc',
      'toll', 'parking', 'wash', 'battery'
    ],
    personal: [
      'buy', 'home', 'family', 'bill', 'bills', 'school', 'personal', 'call',
      'grocery', 'groceries', 'milk', 'vegetable', 'vegetables', 'electric',
      'electricity', 'broadband', 'wifi', 'recharge', 'rent', 'emi', 'bank',
      'market', 'wife', 'husband', 'kid', 'kids', 'son', 'daughter', 'mom',
      'dad', 'parents', 'doctor visit', 'birthday', 'gift', 'laundry', 'repair',
      'plumber', 'water bill', 'gas cylinder', 'lpg', 'amazon', 'order', 'pick up'
    ]
  };

  function countMatches(lowerText, words) {
    let score = 0;
    const matched = [];
    for (const kw of words) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
      if (regex.test(lowerText)) {
        score += kw.includes(' ') ? 2 : 1;
        matched.push(kw);
      }
    }
    return { score, matched };
  }

  function extractDueDate(text) {
    const lower = text.toLowerCase();
    const today = new Date();
    const toISO = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    if (/\btomorrow\b|\btmrw\b|\btmr\b/i.test(lower)) {
      const d = new Date(today);
      d.setDate(d.getDate() + 1);
      return { iso: toISO(d), label: 'Tomorrow' };
    }
    if (/\btoday\b|\btonight\b|\bevening\b|\bmorning\b|\bafternoon\b/i.test(lower)) {
      return { iso: toISO(today), label: 'Today' };
    }
    if (/\bnext week\b/i.test(lower)) {
      const d = new Date(today);
      d.setDate(d.getDate() + 7);
      return { iso: toISO(d), label: 'Next week' };
    }
    if (/\bthis month\b|\bmonthly\b/i.test(lower)) {
      return { iso: toISO(today), label: 'Monthly' };
    }
    return { iso: toISO(today), label: 'Today' };
  }

  function extractVehicleDetails(text) {
    const lower = text.toLowerCase();
    const details = {
      vehicle: 'car',
      entryType: 'distance',
      km: null,
      fuelType: 'CNG',
      quantity: null,
      unit: 'kg',
      cost: null,
      odometer: null
    };

    if (/\b(scooter|bike|activa|scooty|two wheeler|2 wheeler)\b/i.test(lower)) {
      details.vehicle = 'scooter';
      details.fuelType = 'Petrol';
      details.unit = 'L';
    }

    if (/\bpetrol\b/i.test(lower)) {
      details.fuelType = 'Petrol';
      details.unit = 'L';
      details.entryType = 'fuel';
    } else if (/\bdiesel\b/i.test(lower)) {
      details.fuelType = 'Diesel';
      details.unit = 'L';
      details.entryType = 'fuel';
    } else if (/\bcng\b/i.test(lower)) {
      details.fuelType = 'CNG';
      details.unit = 'kg';
      details.entryType = 'fuel';
    } else if (/\b(fuel|refill|tank)\b/i.test(lower)) {
      details.entryType = 'fuel';
    }

    // Distance km
    const kmMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:km|kms|kilometer|kilometers|kilometre|kilometres)\b/);
    if (kmMatch) {
      details.km = parseFloat(kmMatch[1]);
    }

    // Quantity (liters / kg)
    const qtyMatch = lower.match(/(\d+(?:\.\d+)?)\s*(kg|kgs|kilo|kilos|l|lt|ltr|ltrs|liter|liters|litre|litres)\b/);
    if (qtyMatch) {
      details.quantity = parseFloat(qtyMatch[1]);
      details.unit = /^k/i.test(qtyMatch[2]) ? 'kg' : 'L';
      details.entryType = 'fuel';
    }

    // Cost in INR (₹500, rs 500, 500 rupees, inr 500)
    const costMatch =
      lower.match(/(?:₹|rs\.?|inr)\s*(\d+(?:,\d{3})*(?:\.\d+)?)/i) ||
      lower.match(/(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:rupees|rupee|rs\.?|₹|inr)\b/i);
    if (costMatch) {
      details.cost = parseFloat(costMatch[1].replace(/,/g, ''));
      if (details.entryType !== 'fuel' && !details.km) {
        details.entryType = 'fuel';
      }
    }

    // Odometer reading
    const odoMatch = lower.match(/(?:odometer|odo)\s*(?:at|reading|is|:)?\s*(\d{3,7})/i);
    if (odoMatch) {
      details.odometer = parseInt(odoMatch[1], 10);
    }

    // Default commute distance if user says "round trip" or "commute" without a number
    if (details.entryType === 'distance' && details.km === null && /\bround\s*trip|commute\b/i.test(lower)) {
      details.km = null; // app.js will fill configured default (e.g. 120 km)
    }

    return details;
  }

  function parseInput(rawText) {
    const text = (rawText || '').trim();
    if (!text) {
      return {
        text: '',
        category: 'office',
        confidence: 'default',
        matchedKeywords: [],
        priority: 'normal',
        dueDate: extractDueDate('').iso,
        dueLabel: 'Today',
        isBill: false,
        vehicle: null
      };
    }

    const lower = text.toLowerCase();
    const officeRes = countMatches(lower, KEYWORDS.office);
    const vehicleRes = countMatches(lower, KEYWORDS.vehicle);
    const personalRes = countMatches(lower, KEYWORDS.personal);

    // Extra signal: mentions km/rupees with fuel context
    if (/\b\d+\s*(?:km|kms)\b/i.test(lower)) vehicleRes.score += 2;
    if (/\b(cng|petrol|diesel)\b/i.test(lower)) vehicleRes.score += 2;

    let category = 'office';
    let confidence = 'auto';
    let matchedKeywords = officeRes.matched;

    const scores = [
      { cat: 'vehicle', score: vehicleRes.score, matched: vehicleRes.matched },
      { cat: 'office', score: officeRes.score, matched: officeRes.matched },
      { cat: 'personal', score: personalRes.score, matched: personalRes.matched }
    ].sort((a, b) => b.score - a.score);

    if (scores[0].score === 0) {
      category = 'office';
      confidence = 'default';
      matchedKeywords = [];
    } else {
      category = scores[0].cat;
      matchedKeywords = scores[0].matched;
      confidence = scores[0].score > scores[1].score ? 'high' : 'auto';
    }

    const isUrgent = /\b(urgent|asap|critical|immediately|emergency|priority|high|stat)\b/i.test(lower);
    const isBill = /\b(bill|bills|emi|rent|electricity|broadband|wifi|recharge|insurance|premium|subscription)\b/i.test(lower);
    const due = extractDueDate(text);

    return {
      text,
      category,
      confidence,
      matchedKeywords: matchedKeywords.slice(0, 3),
      priority: isUrgent ? 'high' : 'normal',
      dueDate: due.iso,
      dueLabel: due.label,
      isBill,
      vehicle: category === 'vehicle' ? extractVehicleDetails(text) : null
    };
  }

  function createVoiceController(options) {
    const SpeechRec = global.SpeechRecognition || global.webkitSpeechRecognition || null;
    const supported = Boolean(SpeechRec);
    let recognition = null;
    let isListening = false;

    function start(lang) {
      if (!supported) {
        options.onError && options.onError('Voice input is not supported in this browser. Use the text box instead.');
        return false;
      }

      if (isListening) {
        stop();
        return false;
      }

      try {
        recognition = new SpeechRec();
        recognition.lang = lang || 'en-IN';
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
          isListening = true;
          options.onStateChange && options.onStateChange(true);
        };

        recognition.onresult = (event) => {
          let interim = '';
          let finalText = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const chunk = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalText += chunk;
            } else {
              interim += chunk;
            }
          }
          const combined = (finalText || interim).trim();
          options.onTranscript && options.onTranscript(combined, Boolean(finalText));
        };

        recognition.onerror = (event) => {
          let message = 'Voice capture stopped.';
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            message = 'Microphone permission denied. Allow mic access or type below.';
          } else if (event.error === 'no-speech') {
            message = 'No speech detected. Tap the mic and try again.';
          } else if (event.error === 'network') {
            message = 'Voice recognition needs network access. Type your note offline.';
          } else if (event.error === 'aborted') {
            message = '';
          }
          if (message) options.onError && options.onError(message);
        };

        recognition.onend = () => {
          isListening = false;
          options.onStateChange && options.onStateChange(false);
        };

        recognition.start();
        return true;
      } catch (err) {
        isListening = false;
        options.onStateChange && options.onStateChange(false);
        options.onError && options.onError('Could not start microphone. Type your task instead.');
        return false;
      }
    }

    function stop() {
      if (recognition && isListening) {
        try {
          recognition.stop();
        } catch (_) {
          // ignore
        }
      }
      isListening = false;
      options.onStateChange && options.onStateChange(false);
    }

    return {
      supported,
      isListening: () => isListening,
      start,
      stop
    };
  }

  global.PulseVoice = {
    parseInput,
    extractVehicleDetails,
    createVoiceController,
    KEYWORDS
  };
})(window);
