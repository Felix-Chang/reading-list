import { SignIn } from '@clerk/nextjs'

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800 p-4">
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-bold text-white">Reading List</h1>
        <p className="mt-2 text-slate-300">
          Your daily ritual for content consumption. Smart queue decides for you.
        </p>
      </div>

      <SignIn
        appearance={{
          elements: {
            rootBox: 'w-full max-w-md',
            card: 'bg-white rounded-lg shadow-lg',
          },
        }}
        redirectUrl="/"
      />
    </div>
  )
}
