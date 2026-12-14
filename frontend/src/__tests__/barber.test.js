import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import QueueCard from '../components/barber/QueueCard.vue';
import DayOffCalendar from '../components/barber/DayOffCalendar.vue';
import BarChart from '../components/barber/BarChart.vue';
import { barberApi } from '../api';

vi.mock('../api', () => ({
  barberApi: {
    setStatus: vi.fn(),
    schedule: vi.fn(),
    saveSchedule: vi.fn(),
  },
}));

const BASE_BOOKING = {
  id: 5,
  queue_number: 1,
  status: 'waiting',
  price_charged: 250,
  estimated_wait_minutes: 0,
  customer: { name: 'สมหญิง' },
  haircut: { id: 1, name: 'Skin Fade', duration_minutes: 45, image_url: '/samples/skin-fade.svg' },
};

describe('QueueCard button states', () => {
  beforeEach(() => vi.clearAllMocks());

  it('enables only Cutting when waiting and chair is free', () => {
    const w = mount(QueueCard, { props: { booking: { ...BASE_BOOKING, status: 'waiting' }, chairBusy: false } });
    expect(w.find('[data-action="cutting"]').attributes('disabled')).toBeUndefined();
    expect(w.find('[data-action="almost_done"]').attributes('disabled')).toBeDefined();
    expect(w.find('[data-action="completed"]').attributes('disabled')).toBeDefined();
  });

  it('disables Cutting when waiting and chair is busy', () => {
    const w = mount(QueueCard, { props: { booking: { ...BASE_BOOKING, status: 'waiting' }, chairBusy: true } });
    expect(w.find('[data-action="cutting"]').attributes('disabled')).toBeDefined();
  });

  it('enables only Almost Done when cutting, and only Completed when almost_done', () => {
    const wCut = mount(QueueCard, { props: { booking: { ...BASE_BOOKING, status: 'cutting' }, chairBusy: true } });
    expect(wCut.find('[data-action="cutting"]').attributes('disabled')).toBeDefined();
    expect(wCut.find('[data-action="almost_done"]').attributes('disabled')).toBeUndefined();
    expect(wCut.find('[data-action="completed"]').attributes('disabled')).toBeDefined();

    const wAlmost = mount(QueueCard, { props: { booking: { ...BASE_BOOKING, status: 'almost_done' }, chairBusy: true } });
    expect(wAlmost.find('[data-action="almost_done"]').attributes('disabled')).toBeDefined();
    expect(wAlmost.find('[data-action="completed"]').attributes('disabled')).toBeUndefined();
  });

  it('displays customer special note when provided', () => {
    const w = mount(QueueCard, {
      props: { booking: { ...BASE_BOOKING, note: 'ข้างไถเบอร์ 1 ไม่สระผม' }, chairBusy: false },
    });
    expect(w.find('[data-testid="booking-note"]').text()).toContain('ข้างไถเบอร์ 1 ไม่สระผม');
  });
});

describe('DayOffCalendar diff save', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    barberApi.schedule.mockResolvedValue([]);
    barberApi.saveSchedule.mockResolvedValue([]);
  });

  it('sends only dates whose availability actually changed', async () => {
    const w = mount(DayOffCalendar);
    await flushPromises();

    const enabledButtons = w.findAll('button[data-date]:not([disabled])');
    expect(enabledButtons.length).toBeGreaterThan(0);

    const targetDate = enabledButtons[enabledButtons.length - 1].attributes('data-date');
    await enabledButtons[enabledButtons.length - 1].trigger('click');
    await w.find('button.btn-primary').trigger('click');
    await flushPromises();

    expect(barberApi.saveSchedule).toHaveBeenCalledWith(
      [{ date: targetDate, is_available: false }],
      { silent: true },
    );
  });
});

describe('BarChart scaling', () => {
  it('renders proportional bar heights and handles all-zero weeks safely', () => {
    const wZero = mount(BarChart, {
      props: { days: [{ date: '2026-11-30', revenue: 0, cuts: 0 }], todayDate: '2026-11-30' },
    });
    expect(wZero.find('rect').attributes('height')).toBe('0');

    const wData = mount(BarChart, {
      props: {
        days: [
          { date: '2026-11-30', revenue: 500, cuts: 2 },
          { date: '2026-12-01', revenue: 1000, cuts: 4 },
        ],
        todayDate: '2026-12-01',
      },
    });
    const rects = wData.findAll('rect');
    expect(Number(rects[1].attributes('height'))).toBe(120);
    expect(Number(rects[0].attributes('height'))).toBe(60);
  });
});
