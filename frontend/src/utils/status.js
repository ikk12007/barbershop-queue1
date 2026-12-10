// Booking statuses as the API sends them, with the labels both languages use.
// The barber's three action buttons always show Thai + English together, exactly as specified.
export const STATUS_LABEL = {
  waiting: { th: 'รอคิว', en: 'Waiting' },
  cutting: { th: 'กำลังตัดผม', en: 'Cutting' },
  almost_done: { th: 'ใกล้เสร็จแล้ว', en: 'Almost done' },
  completed: { th: 'เสร็จสิ้น', en: 'Completed' },
  cancelled: { th: 'ยกเลิก', en: 'Cancelled' },
};

/** The three one-tap actions. `from` is the status a booking must be in to use the button. */
export const ACTIONS = [
  { to: 'cutting', from: 'waiting', th: 'เริ่มตัดผม', en: 'Cutting' },
  { to: 'almost_done', from: 'cutting', th: 'ใกล้เสร็จแล้ว', en: 'Almost Done' },
  { to: 'completed', from: 'almost_done', th: 'เสร็จสิ้น/รับเงิน', en: 'Completed' },
];

/** Steps of the customer's live tracker, in order. */
export const TRACK_STEPS = ['waiting', 'cutting', 'almost_done', 'completed'];

export const isActive = (status) => status === 'waiting' || status === 'cutting' || status === 'almost_done';
export const isInChair = (status) => status === 'cutting' || status === 'almost_done';
