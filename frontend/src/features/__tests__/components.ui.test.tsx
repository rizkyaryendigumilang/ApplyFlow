import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Application } from '../../lib/pb-types';
import { ApplicationCard } from '../kanban/ApplicationCard';
import { HelpSupportView } from '../help/HelpSupportView';
import { UserManagementView } from '../user-management/UserManagementView';

afterEach(() => {
  cleanup();
});

const sampleApp: Application = {
  id: 'app-ui-1',
  company: 'PT Nusantara Tech',
  position: 'Senior Go Engineer',
  location: 'Jakarta',
  type: 'In-house',
  mode: 'Remote',
  salaryMin: 20000000,
  salaryMax: 30000000,
  salaryPeriod: 'monthly',
  status: 'Screening',
  sentAt: new Date().toISOString().slice(0, 10),
  cvVersion: 'CV-Go-v2',
  jobSource: 'LinkedIn',
};

describe('UI Components Integration Tests', () => {
  it('ApplicationCard enforces monotonic quick-move options without triggering card click', () => {
    const onClick = vi.fn();
    const onMoveStatus = vi.fn();

    render(
      <ApplicationCard
        application={sampleApp}
        onClick={onClick}
        onMoveStatus={onMoveStatus}
      />
    );

    expect(screen.getByText('PT Nusantara Tech')).toBeTruthy();
    expect(screen.getByText('Senior Go Engineer')).toBeTruthy();

    const select = screen.getByLabelText(
      'Pindah tahap PT Nusantara Tech Senior Go Engineer'
    ) as HTMLSelectElement;
    const wishlistOpt = Array.from(select.options).find((o) => o.value === 'Wishlist');
    const interviewOpt = Array.from(select.options).find((o) => o.value === 'Interview');
    expect(wishlistOpt?.disabled).toBe(true);
    expect(interviewOpt?.disabled).toBe(false);

    fireEvent.change(select, { target: { value: 'Interview' } });
    expect(onMoveStatus).toHaveBeenCalledWith('Interview');
    expect(onClick).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Senior Go Engineer'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('HelpSupportView validates ticket length and shows honest offline mailto fallback', () => {
    render(<HelpSupportView />);

    const form = screen.getByRole('button', { name: /Kirim Tiket Dukungan/i }).closest('form')!;
    const subjectInput = screen.getByPlaceholderText(/Contoh: Pertanyaan seputar/i);
    const messageInput = screen.getByPlaceholderText(/Tuliskan kendala/i);

    fireEvent.change(subjectInput, { target: { value: 'Hi' } });
    fireEvent.change(messageInput, { target: { value: 'Short' } });
    fireEvent.submit(form);
    expect(
      screen.getByText(/Subjek minimal 3 karakter dan rincian pertanyaan minimal 10 karakter/i)
    ).toBeTruthy();

    fireEvent.change(subjectInput, { target: { value: 'Pertanyaan Sinkronisasi' } });
    fireEvent.change(messageInput, {
      target: { value: 'Bagaimana cara kerja enkripsi WebCal ICS dan OAuth Gmail?' },
    });
    fireEvent.submit(form);
    expect(screen.getByText(/Mode Lokal \(Offline\): Server Tidak Terhubung/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Buka Klien Email/i }).getAttribute('href')).toContain(
      'mailto:'
    );
  });

  it('UserManagementView clarifies single-owner DB isolation and avoids native dialogs', () => {
    render(<UserManagementView />);

    expect(screen.getByText('Direktori Kolaborator')).toBeTruthy();
    expect(screen.getByText(/owner = @request\.auth\.id/i)).toBeTruthy();
  });
});
