import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import QueueDisplayView from '../views/QueueDisplayView.vue';
import { shopApi } from '../api';

vi.mock('../api', () => ({
  shopApi: {
    queueBoard: vi.fn(),
  },
}));

describe('QueueDisplayView (Live Shop TV Board)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders live shop summary, active chair number, customer note, and waiting list', async () => {
    shopApi.queueBoard.mockResolvedValue({
      shop_name: 'Classic Cuts Loei',
      date: '2026-12-14',
      timezone: 'Asia/Bangkok',
      updated_at: '2026-12-14T05:00:00Z',
      summary: { total_barbers: 2, available_barbers: 2, in_chair: 1, waiting: 1, completed_today: 4 },
      chairs: [
        {
          id: 1,
          name: 'สมชาย ใจดี',
          shop_name: 'สาขาหลัก',
          avatar_url: null,
          open_time: '09:00',
          close_time: '20:00',
          availability: 'available',
          current: {
            id: 11,
            queue_number: 5,
            status: 'cutting',
            customer_name: 'สมหญิง',
            haircut_name: 'Skin Fade',
            duration_minutes: 45,
            note: 'ข้างไถเบอร์ 1',
          },
          waiting: [
            { id: 12, queue_number: 6, customer_name: 'บอย', haircut_name: 'Crew Cut', duration_minutes: 30, note: '' },
          ],
          waiting_count: 1,
          estimated_wait_minutes: 35,
        },
      ],
    });

    const wrapper = mount(QueueDisplayView, {
      global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('Classic Cuts Loei');
    expect(wrapper.text()).toContain('#5');
    expect(wrapper.text()).toContain('สมหญิง');
    expect(wrapper.text()).toContain('ข้างไถเบอร์ 1');
    expect(wrapper.text()).toContain('#6');
    expect(wrapper.text()).toContain('บอย');
    wrapper.unmount();
  });
});
