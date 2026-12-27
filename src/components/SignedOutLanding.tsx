import React from 'react';
import { Layers, Presentation, FolderKanban, ArrowLeft } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SignedOutLandingProps {
  onSignIn: () => void;
  onContinueLocal: () => void;
  isSigningIn: boolean;
  notice?: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  onContinueLocal,
  isSigningIn,
  notice,
}) => {
  return (
    <div className="min-h-screen bg-[#F6F6F8] text-[#1E1E24] flex flex-col">
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-6 py-12">
        <div className="w-full rounded-3xl bg-white p-8 shadow-sm border border-zinc-200/80 md:p-12">
          <div className="flex flex-col items-center text-center">
            <div className="rkn-brand-pill inline-flex h-14 items-center justify-center rounded-full px-10 shadow-md shadow-[#5b4fe9]/20">
              <span
                className="font-display text-3xl font-bold tracking-wider text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                RKN
              </span>
            </div>

            <h1 className="mt-7 max-w-2xl text-3xl font-bold tracking-tight text-[#1E1E24] md:text-4xl [text-wrap:balance]">
              استوديو متكامل لإنشاء الفريمات والرسوم المتحركة
            </h1>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-zinc-600">
              ارسم إطاراً بإطار بطبقات متعددة، شفافية البصلة، مسار صوتي، وتصدير GIF و WebM.
              اربط حساب Google لحفظ مشاريعك على <strong dir="ltr">Google Drive</strong> وتصدير العروض القصصية مباشرة إلى <strong dir="ltr">Google Slides</strong> بسهولة.
            </p>

            {notice && (
              <div
                role="alert"
                className="mt-5 w-full max-w-md rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
              >
                {notice}
              </div>
            )}

            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
              <GoogleSignInButton onClick={onSignIn} loading={isSigningIn} />
              <button
                type="button"
                onClick={onContinueLocal}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white px-6 py-2.5 text-sm font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-[#1E1E24] whitespace-nowrap shrink-0"
              >
                <span>متابعة في الاستوديو المحلي</span>
                <ArrowLeft className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 border-t border-zinc-100 pt-8 md:grid-cols-3">
            <div className="flex flex-col gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF4B72]/10 text-[#FF4B72]">
                <Layers className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-[#1E1E24]">رسم وتحريك احترافي</h2>
              <p className="text-sm leading-relaxed text-zinc-600">
                طبقات غير محدودة، شفافية بصلة قابلة للتخصيص، تعبئة، تحديد حر، وأشكال هندسية مع وضع كلاسيكي واستوديو.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#25b8e8]/10 text-[#0284c7]">
                <FolderKanban className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-[#1E1E24]">Google Drive</h2>
              <p className="text-sm leading-relaxed text-zinc-600">
                احفظ مشاريعك بصيغة قابلة للتعديل، استعدها من أي جهاز، واستورد الصور المرجعية والخلفيات مباشرة من Drive.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7d19ca]/10 text-[#7d19ca]">
                <Presentation className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-[#1E1E24]">Google Slides</h2>
              <p className="text-sm leading-relaxed text-zinc-600">
                حوّل فريماتك وملاحظات المشاهد إلى عرض Storyboard منظم على Google Slides بنقرة واحدة مع توقيت كل إطار.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
