// Enable only after the live rules are backed up and the isolated pilot collection is authorized.
export const CLOUD_PILOT = true;

export const seatTesters = Object.freeze({
  jYcMYuQPMgMiWNaMB25xYDaY5Cm2: '測試社員 1',
  EqvI6oCBBAcqen3h9674TMg9OdX2: '測試社員 2',
  IyV8qPfu5DN4iFVor0xIvPTwzVV2: '測試社員 3'
});

// Registration, linked seating and check-in only. Match meetingsPublic() in Firestore.
export const MEETINGS_PUBLIC_ENABLED = false;
