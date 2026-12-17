// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SendQuestions from '@/app/contest/_components/send-questions'
import ContestTabs from '@/app/contest/_components/contest-tabs'
import SendVoice from '@/app/contest/_components/send-voice'
afterEach(cleanup)
const questions = [{ id: 'q1', text: 'پرسش اول', options: ['الف', 'ب', 'ج', 'د'] }]
it('requires every answer before sending a quiz', async () => {
  render(<SendQuestions contestId="contest-1" questions={questions} />)
  await userEvent.click(screen.getByRole('button', { name: 'ارسال پاسخ‌ها' }))
  expect(screen.getByRole('alert')).toHaveTextContent('تمام سؤالات')
  expect(fetch).not.toHaveBeenCalled()
})
it('sends selected indices and replaces the form with confirmation', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({ success: true }))
  render(<SendQuestions contestId="contest-1" questions={questions} />)
  await userEvent.click(screen.getByRole('radio', { name: 'ب' }))
  await userEvent.click(screen.getByRole('button', { name: 'ارسال پاسخ‌ها' }))
  expect(await screen.findByText('پاسخ‌های شما با موفقیت ثبت شد.')).toBeInTheDocument()
  expect(fetch).toHaveBeenCalledWith('/api/contests/contest-1/quiz', expect.objectContaining({ body: JSON.stringify({ answers: { q1: 1 } }) }))
  expect(screen.queryByRole('button', { name: 'ارسال پاسخ‌ها' })).not.toBeInTheDocument()
})
it('shows server errors and allows retrying a quiz', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({ message: 'مسابقه تمام شده' }, { status: 403 }))
  render(<SendQuestions contestId="contest-1" questions={questions} />)
  await userEvent.click(screen.getByRole('radio', { name: 'الف' }))
  await userEvent.click(screen.getByRole('button', { name: 'ارسال پاسخ‌ها' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('مسابقه تمام شده')
  expect(screen.getByRole('button', { name: 'ارسال پاسخ‌ها' })).toBeEnabled()
})
it('locks the voice mode after quiz submission', () => {
  render(<ContestTabs contestId="contest-1" questions={questions} entryMode="questions" voiceStatus={null} />)
  expect(screen.getByRole('button', { name: 'ارسال صوت' })).toBeDisabled()
  expect(screen.getByText('پاسخ‌های شما قبلاً ثبت شده‌اند.')).toBeInTheDocument()
  expect(screen.queryByRole('radio')).not.toBeInTheDocument()
})
it('locks quiz mode after a voice entry and displays review status', () => {
  render(<ContestTabs contestId="contest-1" questions={questions} entryMode="audio" voiceStatus="APPROVED" />)
  expect(screen.getByRole('button', { name: 'پاسخ به سؤالات' })).toBeDisabled()
  expect(screen.getByText('فایل صوتی شما تأیید شده است.')).toBeInTheDocument()
})
it('uploads a selected voice file and resets the selection on success', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({ message: 'فایل دریافت شد' }))
  render(<SendVoice contestId="contest-1" />)
  const submit = screen.getByRole('button', { name: 'ارسال فایل صوتی' })
  expect(submit).toBeDisabled()
  await userEvent.upload(screen.getByLabelText('انتخاب فایل صوتی'), new File(['voice'], 'voice.mp3', { type: 'audio/mpeg' }))
  expect(screen.getByText('voice.mp3')).toBeInTheDocument()
  await userEvent.click(submit)
  expect(await screen.findByRole('status')).toHaveTextContent('فایل دریافت شد')
  expect(fetch).toHaveBeenCalledWith('/api/contests/contest-1/voice', expect.objectContaining({ method: 'POST', body: expect.any(FormData) }))
  expect(submit).toBeDisabled()
})
it('retains a selected voice file when the server refuses the upload', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({ message: 'حجم فایل زیاد است' }, { status: 400 }))
  render(<SendVoice contestId="contest-1" />)
  await userEvent.upload(screen.getByLabelText('انتخاب فایل صوتی'), new File(['voice'], 'voice.mp3', { type: 'audio/mpeg' }))
  await userEvent.click(screen.getByRole('button', { name: 'ارسال فایل صوتی' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('حجم فایل زیاد است')
  expect(screen.getByRole('button', { name: 'ارسال فایل صوتی' })).toBeEnabled()
})

it('shows guidance instead of an unusable quiz when no questions are published',()=>{
 render(<SendQuestions contestId="contest-1" questions={[]} />)
 expect(screen.getByRole('heading')).toHaveTextContent('سؤال‌های این دوره هنوز آماده نیستند')
 expect(screen.queryByRole('button',{name:'ارسال پاسخ‌ها'})).not.toBeInTheDocument()
 expect(fetch).not.toHaveBeenCalled()
})
it('lets a newcomer switch between voice and quiz tabs before choosing a mode', async () => {
  render(<ContestTabs contestId="contest-1" questions={questions} entryMode={null} voiceStatus={null} />)
  const voice = screen.getByRole('button', { name: 'ارسال صوت' })
  const quiz = screen.getByRole('button', { name: 'پاسخ به سؤالات' })
  expect(voice).toBeEnabled()
  expect(quiz).toBeEnabled()
  expect(screen.queryByText(/شما قبلاً روش شرکت/)).not.toBeInTheDocument()
  expect(screen.getByLabelText('انتخاب فایل صوتی')).toBeInTheDocument()
  await userEvent.click(quiz)
  expect(screen.getByText(/پرسش اول/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ارسال پاسخ‌ها' })).toBeInTheDocument()
  await userEvent.click(voice)
  expect(screen.getByLabelText('انتخاب فایل صوتی')).toBeInTheDocument()
})
it('shows rejected and pending voice review messages', () => {
  const { rerender } = render(
    <ContestTabs contestId="contest-1" questions={questions} entryMode="audio" voiceStatus="REJECTED" />,
  )
  expect(screen.getByText('فایل صوتی شما رد شده است.')).toBeInTheDocument()
  expect(screen.getByText(/شما قبلاً روش شرکت/)).toBeInTheDocument()
  rerender(<ContestTabs contestId="contest-1" questions={questions} entryMode="audio" voiceStatus={null} />)
  expect(screen.getByText('فایل صوتی شما در انتظار بررسی ادمین است.')).toBeInTheDocument()
})
