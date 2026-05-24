'use client'

import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/client'

export default function LoginPage() {
  const supabase = createClient()

  const handleGoogleSignIn = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    })
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800">
      <div className="w-full max-w-md rounded-lg bg-white p-8 shadow-lg">
        <h1 className="mb-2 text-3xl font-bold text-slate-900">Reading List</h1>
        <p className="mb-8 text-slate-600">
          Your daily ritual for content consumption. Smart queue decides for you.
        </p>

        <Button
          onClick={handleGoogleSignIn}
          className="w-full bg-blue-600 hover:bg-blue-700"
          size="lg"
        >
          Continue with Google
        </Button>

        <p className="mt-8 text-center text-sm text-slate-500">
          By signing in, you agree to our Terms of Service
        </p>
      </div>
    </div>
  )
}
