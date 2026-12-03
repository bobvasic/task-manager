import { MoonIcon, SunIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useTheme } from '@/hooks/use-theme'

export function ThemeToggle() {
  const { resolvedTheme, toggle } = useTheme()
  const label =
    resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-label={label}
      title={label}
    >
      <SunIcon className="size-4 transition-transform duration-300 dark:hidden" />
      <MoonIcon className="hidden size-4 transition-transform duration-300 dark:block" />
    </Button>
  )
}
