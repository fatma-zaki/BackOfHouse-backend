import { KeyRound, LogOut } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useSession } from '@/app/providers/session'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { PasswordDialog } from '@/features/auth/components/password-dialog'

/** Profile chip with the signed-in staff member, password and sign-out. */
export function AdminUserMenu() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { role, user, me, signOut } = useSession()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const hasPassword = me.has_password === true

  const handleSignOut = async () => {
    setIsSigningOut(true)
    try {
      await signOut()
      navigate('/login', { replace: true })
    } catch {
      toast.error(t('auth.signOutFailed'))
      setIsSigningOut(false)
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex items-center gap-2.5 border-0 bg-transparent p-0 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t('header.userMenu')}
          >
            <Avatar size="default" className="size-9 bg-primary">
              <AvatarFallback className="bg-primary text-[13px] font-bold text-primary-foreground">
                {user.initials}
              </AvatarFallback>
            </Avatar>
            <span className="hidden min-w-0 flex-col leading-[1.25] sm:flex">
              <span className="truncate text-[13px] font-bold text-foreground">
                {user.name}
              </span>
              <span className="truncate text-[11px] text-muted-foreground">
                {t(`team.roles.${role}`)}
              </span>
            </span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={10}
          className="w-60 rounded-xl border-border p-2 shadow-lg"
        >
          <DropdownMenuLabel className="flex flex-col gap-0.5 px-2.5 py-1.5">
            <span className="truncate text-[13px] font-bold text-foreground">
              {user.name}
            </span>
            {user.email ? (
              <span
                className="truncate text-[11px] font-normal text-muted-foreground"
                dir="ltr"
              >
                {user.email}
              </span>
            ) : null}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="cursor-pointer gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium"
            onSelect={() => setPasswordOpen(true)}
          >
            <KeyRound className="size-4 stroke-[1.8]" aria-hidden="true" />
            <span>
              {t(hasPassword ? 'password.changeTitle' : 'password.setTitle')}
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem
            className="cursor-pointer gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-bold"
            disabled={isSigningOut}
            onSelect={(event) => {
              event.preventDefault()
              void handleSignOut()
            }}
          >
            <LogOut className="size-4 stroke-[1.8]" aria-hidden="true" />
            <span>{t('header.signOut')}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <PasswordDialog
        open={passwordOpen}
        onOpenChange={setPasswordOpen}
        hasPassword={hasPassword}
      />
    </>
  )
}
