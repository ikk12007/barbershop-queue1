import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { withinRadius } from '../utils/geo';
import BarberSheet from '../components/customer/BarberSheet.vue';
import { customerApi } from '../api';
import { ApiError } from '../api/http';

vi.mock('../api', () => ({
  customerApi: {
    join: vi.fn(),
    barberReviews: vi.fn().mockResolvedValue({ average: null, count: 0, reviews: [] }),
  },
}));

const BARBER = {
  id: 10,
  name: 'สมชาย ใจดี',
  distance_m: 12,
  availability: 'available',
  queue_count: 2,
  estimated_wait_minutes: 35,
  skills: [
    { haircut_id: 1, name: 'Skin Fade', price: 250, duration_minutes: 45, image_url: '/samples/skin-fade.svg' },
  ],
};

describe('30m proximity filter and BarberSheet booking flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps barbers within radius and excludes farther barbers, sorted nearest first', () => {
    const filtered30 = withinRadius([
      { id: 1, distance_m: 29.9 },
      { id: 2, distance_m: 30.1 },
      { id: 3, distance_m: 11.9 },
      { id: 4, distance_m: 55 },
    ], 30);
    expect(filtered30.map((b) => b.id)).toEqual([3, 1]);

    const filteredDefault = withinRadius([
      { id: 1, distance_m: 29999 },
      { id: 2, distance_m: 30001 },
      { id: 3, distance_m: 500 },
    ]);
    expect(filteredDefault.map((b) => b.id)).toEqual([3, 1]);
  });

  it('enables Book Queue after selecting a style and submits with latest coordinates', async () => {
    customerApi.join.mockResolvedValue({ id: 99, queue_number: 3, status: 'waiting' });

    const wrapper = mount(BarberSheet, {
      props: { modelValue: true, barber: BARBER, position: { lat: 13.7456, lng: 100.534, accuracy: 10 } },
      global: { stubs: { Teleport: true } },
    });

    const bookBtn = wrapper.find('button.btn-primary');
    expect(bookBtn.attributes('disabled')).toBeDefined();

    await wrapper.find('[role="radio"]').trigger('click');
    expect(bookBtn.attributes('disabled')).toBeUndefined();

    await bookBtn.trigger('click');
    await flushPromises();

    expect(customerApi.join).toHaveBeenCalledWith(
      { barber_id: 10, haircut_id: 1, lat: 13.7456, lng: 100.534 },
      { silent: true },
    );
    expect(wrapper.emitted('booked')).toBeTruthy();
  });

  it('retries once on CONCURRENT_UPDATE and emits refresh on OUT_OF_RANGE', async () => {
    customerApi.join
      .mockRejectedValueOnce(new ApiError({ status: 409, code: 'CONCURRENT_UPDATE' }))
      .mockRejectedValueOnce(new ApiError({ status: 403, code: 'OUT_OF_RANGE' }));

    const wrapper = mount(BarberSheet, {
      props: { modelValue: true, barber: BARBER, position: { lat: 13.7456, lng: 100.534, accuracy: 10 } },
      global: { stubs: { Teleport: true } },
    });

    await wrapper.find('[role="radio"]').trigger('click');
    await wrapper.find('button.btn-primary').trigger('click');
    await flushPromises();

    expect(customerApi.join).toHaveBeenCalledTimes(2);
    expect(wrapper.emitted('refresh')).toBeTruthy();
  });

  it('includes trimmed customer note when entered in BarberSheet', async () => {
    customerApi.join.mockResolvedValue({ id: 100, queue_number: 4, status: 'waiting', note: 'ข้างไถเบอร์ 1' });

    const wrapper = mount(BarberSheet, {
      props: { modelValue: true, barber: BARBER, position: { lat: 13.7456, lng: 100.534, accuracy: 10 } },
      global: { stubs: { Teleport: true } },
    });

    await wrapper.find('[role="radio"]').trigger('click');
    await wrapper.find('#booking-note').setValue('  ข้างไถเบอร์ 1  ');
    await wrapper.find('button.btn-primary').trigger('click');
    await flushPromises();

    expect(customerApi.join).toHaveBeenCalledWith(
      { barber_id: 10, haircut_id: 1, lat: 13.7456, lng: 100.534, note: 'ข้างไถเบอร์ 1' },
      { silent: true },
    );
  });
});
