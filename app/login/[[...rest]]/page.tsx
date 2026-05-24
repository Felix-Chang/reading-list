import { SignIn } from '@clerk/nextjs'

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F2EC] p-6">
      <div className="mb-8 text-center">
        <h1
          className="text-[52px] font-extrabold uppercase leading-none tracking-tight text-[#0F0F0F]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Queue
        </h1>
        <p className="mt-3 text-[13px] text-[#6B7280] max-w-[260px] leading-relaxed">
          Your daily reading ritual. The queue decides what you read today.
        </p>
      </div>

      <SignIn
        appearance={{
          elements: {
            rootBox: 'w-full max-w-md',
            card: 'bg-white rounded-2xl shadow-sm border border-[#E2DDD6]',
            headerTitle: 'font-semibold text-[#0F0F0F]',
            socialButtonsBlockButton: 'border border-[#E2DDD6] hover:border-[#1D5EFF] transition-colors',
            formButtonPrimary: 'bg-[#1D5EFF] hover:opacity-90 transition-opacity',
          },
        }}
        fallbackRedirectUrl="/"
      />
    </div>
  )
}
