import { Switch } from "@/components/ui/switch"
import { useTheme } from "@/components/theme-provider"

export function DarkModeSwitch() {
  const { theme, setTheme } = useTheme()
  return (
    <Switch
      checked={theme === "dark"}
      onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
    />
  )
}
