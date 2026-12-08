import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  BookOpen,
  PackageOpen,
  ArrowRight,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  Cpu,
  ExternalLink,
  FolderOpen,
  Gamepad2,
  Code2,
  Copy,
  HardDrive,
  Home,
  Loader2,
  Maximize2,
  Minus,
  Moon,
  MoreHorizontal,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  UserRound,
  X,
  Zap
} from "lucide-react";
import type {
  BootstrapData,
  InstanceConfig,
  InstallProgress,
  LauncherSettings,
  MinecraftVersionInfo,
  ThemeMode,
  AppLanguage,
  ModLoaderType,
  ModSearchSort,
  ModrinthProject,
  InstalledMod,
  ZentrixApi
} from "../../shared/types";

declare global {
  interface Window {
    zentrix: ZentrixApi;
  }
}

type Page = "home" | "instances" | "mods" | "settings";
type Toast = { type: "success" | "error" | "info"; message: string };

const faTranslations: Record<string, string> = {
  "Preparing your workspace": "در حال آماده‌سازی محیط کار",
  "Good morning": "صبح بخیر",
  "Good afternoon": "ظهر بخیر",
  "Good evening": "عصر بخیر",
  "Never played": "هنوز بازی نشده",
  "MINECRAFT JAVA LAUNCHER": "لانچر ماینکرفت جاوا",
  "WORKSPACE": "فضای کار",
  "Overview": "نمای کلی",
  "Instances": "نسخه‌های بازی",
  "Settings": "تنظیمات",
  "YOUR INSTANCES": "نسخه‌های شما",
  "Create instance": "ساخت نسخه",
  "Your worlds start here.": "ماجراجویی شما از اینجا شروع می‌شود.",
  "Play with confidence": "با خیال راحت بازی کن",
  "Official game files. Isolated worlds.": "فایل‌های رسمی بازی؛ محیط‌های جداگانه.",
  "Project on GitHub": "پروژه در گیت‌هاب",
  "Toggle theme": "تغییر پوسته",
  "OVERVIEW": "نمای کلی",
  "INSTANCES": "نسخه‌ها",
  "SETTINGS": "تنظیمات",
  "YOUR ADVENTURE STARTS HERE": "ماجراجویی تو از اینجا شروع می‌شود",
  "New instance": "نسخهٔ جدید",
  "One launcher.": "یک لانچر.",
  "Every adventure.": "برای هر ماجراجویی.",
  "Keep versions, settings and game files organized in one beautifully simple place.": "نسخه‌ها، تنظیمات و فایل‌های بازی را در یک محیط ساده و منظم مدیریت کن.",
  "Create your first instance": "اولین نسخهٔ بازی را بساز",
  "Vanilla": "ماینکرفت خام",
  "Isolated": "جداگانه",
  "Game profiles created": "پروفایل‌های ساخته‌شده",
  "READY TO PLAY": "آمادهٔ بازی",
  "Installed game versions": "نسخه‌های نصب‌شده",
  "LATEST RELEASE": "آخرین انتشار",
  "Official Mojang metadata": "اطلاعات رسمی موجانگ",
  "Recent instances": "نسخه‌های اخیر",
  "Jump back into a world you already know.": "به دنیایی که قبلاً ساخته‌ای برگرد.",
  "All instances": "همهٔ نسخه‌ها",
  "YOUR GAME LIBRARY": "کتابخانهٔ بازی‌های تو",
  "Every profile gets its own saves, settings and game configuration.": "هر نسخه، فایل‌های ذخیره و تنظیمات مخصوص خودش را دارد.",
  "ALL INSTANCES": "همهٔ نسخه‌ها",
  "TOTAL": "مجموع",
  "READY": "آماده",
  "NOT INSTALLED": "نصب‌نشده",
  "SELECTED INSTANCE": "نسخهٔ انتخاب‌شده",
  "Save instance name": "ذخیرهٔ نام نسخه",
  "Delete instance": "حذف نسخه",
  "Installed and ready to play": "نصب شده و آمادهٔ اجرا",
  "Game files will be installed on first launch": "فایل‌های بازی هنگام اولین اجرا نصب می‌شوند",
  "CREATED": "زمان ساخت",
  "LAST PLAYED": "آخرین بازی",
  "Instance settings": "تنظیمات نسخه",
  "Java executable": "فایل اجرایی جاوا",
  "Use global Java / system PATH": "استفاده از جاوای عمومی / مسیر سیستم",
  "Browse": "انتخاب",
  "Minimum memory": "حداقل حافظه",
  "Maximum memory": "حداکثر حافظه",
  "Memory is reserved for Minecraft when it starts.": "این مقدار حافظه هنگام اجرای ماینکرفت در اختیار بازی قرار می‌گیرد.",
  "Additional JVM arguments": "آرگومان‌های اضافی JVM",
  "One JVM argument per line. This instance overrides the global default.": "هر آرگومان را در یک خط بنویس. این تنظیمات بر مقدار عمومی اولویت دارد.",
  "Play now": "بازی کن",
  "Install & play": "نصب و اجرا",
  "Open folder": "باز کردن پوشه",
  "Select an instance": "یک نسخه را انتخاب کن",
  "Choose an instance to see its settings and actions.": "برای دیدن تنظیمات و عملیات، یک نسخه را انتخاب کن.",
  "MAKE IT YOURS": "شخصی‌سازی لانچر",
  "Tune ZentrixPad to your computer and the way you play.": "ZentrixPad را مطابق سیستم و سلیقهٔ خودت تنظیم کن.",
  "Appearance": "ظاهر برنامه",
  "Choose the look that feels right.": "پوستهٔ موردعلاقه‌ات را انتخاب کن.",
  "Dark mode": "حالت تاریک",
  "Light mode": "حالت روشن",
  "Java & memory": "جاوا و حافظه",
  "Global defaults for newly created instances.": "تنظیمات پیش‌فرض برای نسخه‌های جدید.",
  "Java executable path": "مسیر فایل اجرایی جاوا",
  "Automatically detect Java from PATH": "شناسایی خودکار جاوا از PATH",
  "Minimum RAM (MB)": "حداقل RAM (مگابایت)",
  "Maximum RAM (MB)": "حداکثر RAM (مگابایت)",
  "The maximum must be at least 256 MB above the minimum. Changes apply as defaults to new instances.": "حداکثر حافظه باید دست‌کم ۲۵۶ مگابایت بیشتر از حداقل باشد. این تغییرات پیش‌فرض نسخه‌های جدید هستند.",
  "Advanced JVM arguments": "تنظیمات پیشرفتهٔ JVM",
  "Optional flags, one argument per line.": "گزینه‌های اختیاری؛ هر آرگومان در یک خط.",
  "Only use JVM options you understand. Invalid arguments can prevent the game from starting.": "فقط گزینه‌هایی را وارد کن که می‌شناسی. آرگومان اشتباه ممکن است مانع اجرای بازی شود.",
  "Local Account": "حساب محلی",
  "Create an offline player profile. No Microsoft login, email, or password.": "یک پروفایل آفلاین بساز؛ بدون ورود مایکروسافت، ایمیل یا رمز عبور.",
  "Local profile · Offline UUID active": "پروفایل محلی · شناسهٔ آفلاین فعال",
  "Remove profile": "حذف پروفایل",
  "Choose your player name": "نام بازیکن را انتخاب کن",
  "Use 3–16 letters, numbers, or underscores.": "از ۳ تا ۱۶ حرف انگلیسی، عدد یا زیرخط استفاده کن.",
  "Create Local Account": "ساخت حساب محلی",
  "Local profiles work in single-player and on servers configured for offline-mode. Servers requiring Microsoft authentication will not accept this profile.": "پروفایل محلی در بازی تک‌نفره و سرورهای دارای offline-mode کار می‌کند. سرورهایی که ورود رسمی مایکروسافت می‌خواهند این پروفایل را نمی‌پذیرند.",
  "Save settings": "ذخیرهٔ تنظیمات",
  "Independent community project · Not affiliated with Mojang or Microsoft": "پروژه‌ای مستقل و اجتماعی · بدون وابستگی به موجانگ یا مایکروسافت",
  "Help & feedback": "راهنما و بازخورد",
  "NEW GAME PROFILE": "پروفایل جدید بازی",
  "Create an instance": "ساخت نسخهٔ بازی",
  "Give this world a name and choose the Minecraft version to install.": "برای این نسخه نام بگذار و نسخهٔ ماینکرفت موردنظرت را انتخاب کن.",
  "Instance name": "نام نسخه",
  "Minecraft version": "نسخهٔ ماینکرفت",
  "Releases": "نسخه‌های پایدار",
  "Snapshots": "نسخه‌های آزمایشی",
  "All": "همه",
  "Search versions…": "جست‌وجوی نسخه‌ها…",
  "No matching versions found.": "نسخه‌ای پیدا نشد.",
  "Cancel": "لغو",
  "Version metadata is provided by Mojang's official manifest.": "اطلاعات نسخه‌ها از فهرست رسمی موجانگ دریافت می‌شود.",
  "Stop game": "توقف بازی",
  "MINECRAFT JAVA": "ماینکرفت جاوا",
  "Manage": "مدیریت",
  "Play": "بازی",
  "Install": "نصب",
  "Nothing here. Yet.": "هنوز چیزی اینجا نیست.",
  "Create your first instance and ZentrixPad will keep its files and settings neatly organized.": "اولین نسخه را بساز تا ZentrixPad فایل‌ها و تنظیماتش را مرتب نگه دارد.",
  "STEP": "مرحله",
  "OF": "از",
  "QUICK START GUIDE": "راهنمای شروع سریع",
  "Welcome to ZentrixPad": "به ZentrixPad خوش آمدی",
  "Your launcher home shows your game profiles, installation status and the fastest way to start playing.": "صفحهٔ اصلی، نسخه‌های بازی، وضعیت نصب و راه سریع شروع بازی را نشان می‌دهد.",
  "Create your first game instance": "اولین نسخهٔ بازی را بساز",
  "An instance is a separate Minecraft setup. You can keep different game versions and saves safely separated.": "هر نسخه یک محیط مستقل ماینکرفت است. می‌توانی نسخه‌ها و فایل‌های ذخیرهٔ متفاوت را جدا نگه داری.",
  "Manage your instances": "نسخه‌های بازی را مدیریت کن",
  "Choose a version to rename it, adjust memory, select Java or open its game folder.": "یک نسخه را انتخاب کن تا نامش را عوض کنی، حافظه و جاوا را تنظیم کنی یا پوشه‌اش را باز کنی.",
  "Before launching, open Settings and choose a player name. This is an offline profile, not a Microsoft account.": "قبل از اجرا، وارد تنظیمات شو و نام بازیکن را انتخاب کن. این یک پروفایل آفلاین است، نه حساب مایکروسافت.",
  "Personalize your launcher": "لانچر را شخصی‌سازی کن",
  "Switch between Persian and English, choose Light or Dark mode, and set a comfortable interface zoom.": "بین فارسی و انگلیسی جابه‌جا شو، پوستهٔ روشن یا تاریک را انتخاب کن و Zoom دلخواهت را تنظیم کن.",
  "Skip guide": "رد کردن راهنما",
  "Back": "قبلی",
  "Next step": "مرحلهٔ بعد",
  "Finish guide": "پایان راهنما",
  "Quick guide": "راهنمای سریع",
  "Language & zoom": "زبان و بزرگ‌نمایی",
  "Choose your interface language and comfortable size.": "زبان و اندازهٔ مناسب محیط برنامه را انتخاب کن.",
  "English": "English",
  "Persian": "فارسی",
  "Interface zoom": "بزرگ‌نمایی محیط",
  "Reset": "بازنشانی",
  "Switch language": "تغییر زبان",
  "Set up profile": "ساخت پروفایل",
  "Create a player profile before your first launch.": "قبل از اولین اجرا، یک پروفایل بازیکن بساز.",
  "Set up account": "تنظیم حساب",
  "Mods": "مودها",
  "MODS": "مودها",
  "Mod Installer": "نصب‌کنندهٔ مود",
  "Browse and install compatible mods for this game profile.": "مودهای سازگار با این نسخهٔ بازی را پیدا و نصب کن.",
  "Choose an instance": "یک نسخهٔ بازی انتخاب کن",
  "Install Fabric": "نصب Fabric",
  "Install Quilt": "نصب Quilt",
  "Recommended": "پیشنهادی",
  "Popular mod loader with a large ecosystem.": "لودر محبوب با مجموعهٔ بزرگی از مودها.",
  "Lightweight loader compatible with many Fabric mods.": "لودر سبک که با بسیاری از مودهای Fabric سازگار است.",
  "Loader version is selected automatically for this Minecraft version.": "نسخهٔ مناسب Loader برای این نسخهٔ ماینکرفت خودکار انتخاب می‌شود.",
  "Search Modrinth": "جست‌وجو در Modrinth",
  "Search mods by name…": "جست‌وجوی مود با نام…",
  "Search": "جست‌وجو",
  "Installed mods": "مودهای نصب‌شده",
  "Update all": "به‌روزرسانی همه",
  "No mods installed yet.": "هنوز مودی نصب نشده است.",
  "No mods found. Try another search.": "مودی پیدا نشد؛ عبارت دیگری را جست‌وجو کن.",
  "Installed": "نصب‌شده",
  "Remove": "حذف",
  "Auto version": "نسخهٔ خودکار",
  "Automatically selects the newest build compatible with this Minecraft version and loader.": "جدیدترین نسخهٔ سازگار با نسخهٔ ماینکرفت و Loader را خودکار انتخاب می‌کند.",
  "Loader": "لودر",
  "Changing your name creates a new offline player identity.": "تغییر نام، شناسهٔ آفلاین بازیکن را هم تغییر می‌دهد.",
  "Save name": "ذخیرهٔ نام",
  "This is an offline profile, not a Microsoft account.": "این پروفایل آفلاین است و حساب مایکروسافت نیست.",
  "Changing the profile name may make existing worlds treat you as a new player.": "با تغییر نام، ممکن است دنیاهای قبلی تو را بازیکن جدیدی در نظر بگیرند.",
  "Your settings and profile are stored on this device.": "تنظیمات و پروفایل تو روی همین دستگاه ذخیره می‌شوند.",
  "Install Fabric or Quilt first to browse mods.": "برای دیدن مودها ابتدا Fabric یا Quilt را نصب کن.",
  "Search results": "نتایج جست‌وجو",
  "Could not load mods.": "بارگذاری مودها انجام نشد.",
  "Could not install this mod.": "نصب این مود انجام نشد.",
  "Could not remove this mod.": "حذف این مود انجام نشد.",
  "Could not install the loader.": "نصب Loader انجام نشد.",
  "All mods are up to date.": "همهٔ مودها به‌روز هستند.",
  "Mod and required dependencies installed.": "مود و وابستگی‌های ضروری آن نصب شدند.",
  "Mod removed.": "مود حذف شد.",
  "Local Account name changed.": "نام حساب محلی تغییر کرد.",
  "Player names must be 3–16 letters, numbers, or underscores.": "نام بازیکن باید ۳ تا ۱۶ حرف انگلیسی، عدد یا زیرخط باشد.",
  "Offline player ID": "شناسهٔ آفلاین بازیکن",
  "Copy ID": "کپی شناسه",
  "Offline player ID copied.": "شناسهٔ بازیکن کپی شد.",
  "Could not copy the player ID.": "کپی شناسهٔ بازیکن انجام نشد.",
  "Local Account name changed. Player data copied:": "نام حساب محلی تغییر کرد. فایل‌های اطلاعات بازیکن کپی‌شده:",
  "Worlds scanned:": "دنیاهای بررسی‌شده:",
  "existing player-data files were preserved.": "فایل اطلاعات بازیکن از قبل وجود داشت و بدون تغییر حفظ شد.",
  "Player name is valid.": "نام بازیکن معتبر است.",
  "Use 3–16 English letters, numbers or underscores.": "از ۳ تا ۱۶ حرف انگلیسی، عدد یا زیرخط استفاده کن.",
  "Relevance": "مرتبط‌ترین",
  "Most downloaded": "پربازدیدترین",
  "Newest": "جدیدترین",
  "Recently updated": "تازه‌به‌روزرسانی‌شده",
  "Remove this Local Account from this device?": "این حساب محلی از دستگاه حذف شود؟",
  "Change the offline player identity? Existing worlds may store player data under the previous ID.": "شناسهٔ آفلاین بازیکن تغییر کند؟ ممکن است اطلاعات بازیکن در دنیاهای قبلی با شناسهٔ قبلی ذخیره شده باشد.",

  "MODRINTH MOD LIBRARY": "کتابخانهٔ مود Modrinth",
  "MOD SUPPORT SETUP": "راه‌اندازی پشتیبانی مود",
  "Choose a mod loader": "یک Loader برای مودها انتخاب کن",
  "Select Fabric or Quilt to enable compatible mods. The latest stable loader for this profile is chosen automatically.": "برای فعال کردن مودها Fabric یا Quilt را انتخاب کن. آخرین نسخهٔ پایدار و سازگار به‌صورت خودکار انتخاب می‌شود.",
  "Recommended · large mod ecosystem": "پیشنهادی · مجموعهٔ بزرگ مودها",
  "Lightweight · Fabric-compatible projects": "سبک · سازگار با پروژه‌های Fabric",
  "A different loader requires a separate instance. Existing saves and settings stay in this instance.": "برای Loader متفاوت باید نسخهٔ بازی جداگانه بسازی. دنیاها و تنظیمات این نسخه حفظ می‌شوند.",
  "AUTO VERSION": "انتخاب خودکار نسخه",
  "Auto version matching": "هماهنگ‌سازی خودکار نسخه",
  "compatible projects": "پروژهٔ سازگار",
  "installed": "نصب‌شده",
  "Search Modrinth and add your first compatible mod.": "در Modrinth جست‌وجو کن و اولین مود سازگارت را نصب کن.",
  "Only compatible versions for this instance are displayed.": "فقط نسخه‌های سازگار با این پروفایل نمایش داده می‌شوند.",
  "View on Modrinth": "مشاهده در Modrinth",
  "Active Local Account": "حساب محلی فعال",
  "This profile is stored on this device only.": "این پروفایل فقط روی همین دستگاه ذخیره می‌شود.",
  "This is an offline profile, not a Microsoft account. It works in single-player and on servers configured for offline-mode; online-mode servers will reject it.": "این یک پروفایل آفلاین است، نه حساب مایکروسافت. در بازی تک‌نفره و سرورهای offline-mode کار می‌کند؛ سرورهای online-mode آن را نمی‌پذیرند.",
  "Changing the profile name may make existing worlds treat you as a new player. Back up your worlds before changing the player name.": "با تغییر نام، ممکن است دنیاهای قبلی تو را بازیکن تازه‌ای بشناسند. پیش از تغییر نام از دنیاهایت نسخهٔ پشتیبان بگیر.",
  "Could not change the Local Account name.": "تغییر نام حساب محلی انجام نشد.",
  "Could not update mods.": "به‌روزرسانی مودها انجام نشد.",
  "Fabric": "Fabric",
  "Quilt": "Quilt",
  "Minecraft closed normally.": "ماینکرفت به‌درستی بسته شد.",
  "Minecraft has closed. Check the game log if it did not exit as expected.": "ماینکرفت بسته شد. اگر بازی درست خارج نشد، گزارش خطا را بررسی کن.",
  "Your new instance is ready to install.": "نسخهٔ جدیدت آمادهٔ نصب است.",
  "Create a Local Account in Settings before launching Minecraft.": "قبل از اجرای ماینکرفت، در تنظیمات یک حساب محلی بساز.",
  "Could not reach Mojang right now. Your saved instances are still available.": "در حال حاضر اتصال به موجانگ ممکن نیست؛ نسخه‌های ذخیره‌شده همچنان در دسترس‌اند.",
  "Preparing your game": "در حال آماده‌سازی بازی",
  "Theme could not be saved.": "ذخیرهٔ پوسته انجام نشد.",
  "Minecraft could not be launched.": "اجرای ماینکرفت ممکن نشد.",
  "Could not create the instance.": "ساخت نسخه انجام نشد.",
  "Could not create the Local Account.": "ساخت حساب محلی انجام نشد.",
  "Could not save settings.": "ذخیرهٔ تنظیمات انجام نشد.",
  "Language": "زبان",
  "Version": "نسخه",
  "Minecraft": "ماینکرفت",
  "INSTALLED": "نصب‌شده",
  "NEW": "جدید",
  "View all": "نمایش همهٔ",
  "instances": "نسخه",
  "Local profile": "پروفایل محلی",
  "is ready.": "آماده است.",
  "Launching": "در حال اجرای",
  "Delete": "حذف",
  "and its local game data? This cannot be undone.": "و اطلاعات بازی آن؟ این کار قابل بازگشت نیست.",
  
  "Saved accounts": "حساب‌های ذخیره‌شده",
  "Active Local Account": "حساب محلی فعال",
  "Active Microsoft Account": "حساب مایکروسافت فعال",
  "OFFLINE PROFILE": "پروفایل آفلاین",
  "MICROSOFT PROFILE": "پروفایل مایکروسافت",
  "Offline profile · This device only": "پروفایل آفلاین · فقط روی این دستگاه",
  "Official Microsoft profile": "پروفایل رسمی مایکروسافت",
  "Offline player ID": "شناسه بازیکن آفلاین",
  "Copy ID": "کپی شناسه",
  "Save name": "ذخیره نام",
  "Use 3–16 letters, numbers, or underscores.": "از ۳ تا ۱۶ حرف، عدد یا زیرخط استفاده کن.",
  "PlayerName": "نام بازیکن",
  "Player name is valid.": "نام بازیکن معتبر است.",
  "Use 3–16 English letters, numbers or underscores.": "از ۳ تا ۱۶ حرف انگلیسی، عدد یا زیرخط استفاده کن.",
  "Player names must be 3–16 letters, numbers, or underscores.": "نام بازیکن باید ۳ تا ۱۶ حرف، عدد یا زیرخط داشته باشد.",
  "Add Microsoft Account": "افزودن حساب مایکروسافت",
  "Add Local Account": "افزودن حساب محلی",
  "Select or add an account before launching Minecraft.": "قبل از اجرای Minecraft یک حساب انتخاب یا اضافه کن.",
  "Your profile is stored locally on this device.": "پروفایل تو روی همین دستگاه ذخیره می‌شود.",
  "Accounts are stored on this device. Microsoft refresh credentials are encrypted by the operating system.": "حساب‌ها روی همین دستگاه ذخیره می‌شوند. اطلاعات تمدید ورود مایکروسافت با سیستم‌عامل رمزگذاری می‌شود.",
  "When you rename a Local Account, ZentrixPad copies player data (inventory, statistics and advancements) to the new ID and keeps the original files as a backup.": "هنگام تغییر نام Local Account، اطلاعات بازیکن (وسایل، آمار و پیشرفت‌ها) به شناسه جدید کپی می‌شود و فایل‌های قبلی به‌عنوان پشتیبان باقی می‌مانند.",
"Accounts": "حساب‌ها",
  "Saved accounts": "حساب‌های ذخیره‌شده",
  "Active account": "حساب فعال",
  "Active Local Account": "حساب محلی فعال",
  "Active Microsoft Account": "حساب مایکروسافت فعال",
  "Add Local Account": "افزودن حساب محلی",
  "Add Microsoft Account": "افزودن حساب مایکروسافت",
  "Microsoft Account": "حساب مایکروسافت",
  "Official Microsoft profile": "پروفایل رسمی مایکروسافت",
  "Offline profile · This device only": "پروفایل آفلاین · فقط روی این دستگاه",
  "Remove account": "حذف حساب",
  "No active account": "هیچ حسابی انتخاب نشده است",
  "Select an account before launching Minecraft.": "برای اجرای ماینکرفت ابتدا یک حساب انتخاب کن.",
  "Open the Microsoft sign-in page and enter this code:": "صفحه ورود مایکروسافت را باز کن و این کد را وارد کن:",
  "Open Microsoft sign-in page": "باز کردن صفحه ورود مایکروسافت",
  "Import Modrinth modpack": "وارد کردن مودپک Modrinth",
  "Importing modpack…": "در حال وارد کردن مودپک…",
  "Modpack imported successfully.": "مودپک با موفقیت وارد شد.",
  "Could not import this modpack.": "وارد کردن این مودپک انجام نشد.",
  "Create multiple local profiles or connect more than one Microsoft account.": "چند پروفایل محلی بساز یا چند حساب مایکروسافت را متصل کن.",
  "Accounts are stored on this device. Microsoft refresh credentials are encrypted by the operating system.": "حساب‌ها روی همین دستگاه نگهداری می‌شوند. اطلاعات تمدید ورود مایکروسافت با کمک سیستم‌عامل رمزگذاری می‌شود.",
  "Choose Fabric, Quilt, Forge, or NeoForge to enable compatible mods.": "برای فعال‌کردن مودهای سازگار، یکی از Loaderهای Fabric، Quilt، Forge یا NeoForge را نصب کن.",
  "Remove this account from ZentrixPad?": "این حساب از ZentrixPad حذف شود؟",
  "Sign in with Microsoft": "ورود با مایکروسافت",
  "Use your Microsoft account to sign in securely.": "برای ورود امن از حساب مایکروسافت خود استفاده کن.",
  "Active account changed.": "حساب فعال تغییر کرد.",
  "Microsoft Account connected successfully.": "حساب مایکروسافت با موفقیت متصل شد.",
  "Microsoft sign-in failed.": "ورود مایکروسافت انجام نشد.",
  "Could not remove this account.": "حذف این حساب انجام نشد.",
  "Could not switch accounts.": "تغییر حساب انجام نشد.",
  "MICROSOFT PROFILE": "پروفایل مایکروسافت",
  "Local": "محلی",
  "Microsoft": "مایکروسافت",
  "Account": "حساب",
  "Account profile": "پروفایل حساب",
  "Minecraft Java profile": "پروفایل Minecraft Java",
  "No account selected": "هیچ حسابی انتخاب نشده است"
};
const enTranslations = Object.fromEntries(Object.entries(faTranslations).map(([key, value]) => [value, key]));
const originalText = new WeakMap<Text, string>();

function localizeDom(root: HTMLElement, language: AppLanguage): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Text | null;
  while ((node = walker.nextNode() as Text | null)) {
    const current = node.nodeValue ?? "";
    const trimmed = current.trim();
    if (!trimmed) continue;
    let original = originalText.get(node);
    if (original === undefined) {
      original = trimmed;
      originalText.set(node, original);
    } else if (trimmed !== original && trimmed !== faTranslations[original] && trimmed !== enTranslations[original]) {
      original = trimmed;
      originalText.set(node, original);
    }
    const translated = language === "fa" ? (faTranslations[original] ?? (original.startsWith("Minecraft ") ? "ماینکرفت " + original.slice(10) : original)) : original;
    if (translated !== trimmed) {
      const leading = current.match(/^\\s*/)?.[0] ?? "";
      const trailing = current.match(/\\s*$/)?.[0] ?? "";
      node.nodeValue = leading + translated + trailing;
    }
  }
  const attributes = ["placeholder", "title", "aria-label"];
  root.querySelectorAll<HTMLElement>("*").forEach((element) => {
    for (const attribute of attributes) {
      const value = element.getAttribute(attribute);
      if (!value) continue;
      const translated = language === "fa" ? (faTranslations[value] ?? value) : (enTranslations[value] ?? value);
      if (translated !== value) element.setAttribute(attribute, translated);
    }
  });
}

const tutorialPages: Page[] = ["home", "home", "instances", "settings", "settings"];

const initialSettings: LauncherSettings = {
  theme: "dark",
  language: "en",
  zoom: 100,
  minMemory: 1024,
  maxMemory: 4096,
  javaPath: "",
  extraJvmArgs: ""
};

function formatDate(value?: string): string {
  if (!value) return document.documentElement.lang === "fa" ? "هنوز بازی نشده" : "Never played";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return document.documentElement.lang === "fa" ? "هنوز بازی نشده" : "Never played";
  return new Intl.DateTimeFormat(document.documentElement.lang === "fa" ? "fa-IR" : undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

function greeting(): string {
  const hour = new Date().getHours();
  const fa = document.documentElement.lang === "fa";
  if (hour < 12) return fa ? "صبح بخیر" : "Good morning";
  if (hour < 18) return fa ? "ظهر بخیر" : "Good afternoon";
  return fa ? "عصر بخیر" : "Good evening";
}

function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [page, setPage] = useState<Page>("home");
  const [instances, setInstances] = useState<InstanceConfig[]>([]);
  const [settings, setSettings] = useState<LauncherSettings>(initialSettings);
  const [versions, setVersions] = useState<MinecraftVersionInfo[]>([]);
  const [latestRelease, setLatestRelease] = useState("Loading…");
  const [account, setAccount] = useState<BootstrapData["account"]>(null);
  const [accounts, setAccounts] = useState<BootstrapData["accounts"]>([]);
  const [microsoftLoginBusy, setMicrosoftLoginBusy] = useState(false);
  const [microsoftLoginInfo, setMicrosoftLoginInfo] = useState<{ code: string; verificationUri: string } | null>(null);
  const [modpackBusy, setModpackBusy] = useState(false);
  const [localAccountName, setLocalAccountName] = useState("Player");
  const [localAccountBusy, setLocalAccountBusy] = useState(false);
  const [accountNameDraft, setAccountNameDraft] = useState("Player");
  const [accountRenameBusy, setAccountRenameBusy] = useState(false);
  const [modQuery, setModQuery] = useState("");
  const [modSort, setModSort] = useState<ModSearchSort>("relevance");
  const [modResults, setModResults] = useState<ModrinthProject[]>([]);
  const [installedMods, setInstalledMods] = useState<InstalledMod[]>([]);
  const [modsSearchBusy, setModsSearchBusy] = useState(false);
  const [modLoaderBusy, setModLoaderBusy] = useState<ModLoaderType | null>(null);
  const [modActionBusy, setModActionBusy] = useState<string | null>(null);
  const [modsUpdateBusy, setModsUpdateBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [instanceJvmDraft, setInstanceJvmDraft] = useState("");
  const [instanceMinMemoryDraft, setInstanceMinMemoryDraft] = useState(1024);
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("My Minecraft");
  const [createVersion, setCreateVersion] = useState("");
  const [versionFilter, setVersionFilter] = useState<"release" | "snapshot" | "all">("release");
  const [versionSearch, setVersionSearch] = useState("");
  const [installProgress, setInstallProgress] = useState<InstallProgress | null>(null);
  const [busyInstanceId, setBusyInstanceId] = useState<string | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [booting, setBooting] = useState(true);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);

  const selectedInstance = instances.find((item) => item.id === selectedId) ?? null;
  const installedCount = instances.filter((item) => item.installed).length;
  const localAccountNameValid = /^[A-Za-z0-9_]{3,16}$/.test(localAccountName.trim());
  const accountNameValid = /^[A-Za-z0-9_]{3,16}$/.test(accountNameDraft.trim());
  const modLoaderReady = selectedInstance?.modLoader === "fabric" || selectedInstance?.modLoader === "quilt" || selectedInstance?.modLoader === "forge" || selectedInstance?.modLoader === "neoforge";
  const installedModIds = useMemo(() => new Set(installedMods.map((item) => item.projectId)), [installedMods]);
  const t = (value: string) => settings.language === "fa" ? (faTranslations[value] ?? value) : value;

  useEffect(() => {
    setAccountNameDraft(account?.name ?? "Player");
  }, [account?.name]);

  useEffect(() => {
    setRenameDraft(selectedInstance?.name ?? "");
    setInstanceJvmDraft(selectedInstance?.extraJvmArgs ?? "");
    setInstanceMinMemoryDraft(selectedInstance?.minMemory ?? 1024);
  }, [selectedInstance?.id]);

  const filteredVersions = useMemo(() => {
    const query = versionSearch.trim().toLowerCase();
    return versions.filter((version) => {
      const matchType =
        versionFilter === "all" ||
        version.type === versionFilter ||
        (versionFilter === "snapshot" && version.type !== "release") ||
        (versionFilter === "release" && version.type === "release");
      return matchType && (!query || version.id.toLowerCase().includes(query));
    });
  }, [versions, versionFilter, versionSearch]);

  function notify(message: string, type: Toast["type"] = "info") {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 4200);
  }

  function applyPreferences(theme: ThemeMode, language: AppLanguage, zoom: number) {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.lang = language;
    root.dir = language === "fa" ? "rtl" : "ltr";
    root.style.zoom = `${Math.max(80, Math.min(125, zoom)) / 100}`;
  }

  useEffect(() => {
    if (booting) return;
    applyPreferences(settings.theme, settings.language, settings.zoom);
    const target = document.getElementById("root");
    if (!target) return;
    const updateText = () => localizeDom(target, settings.language);
    updateText();
    const observer = new MutationObserver(updateText);
    observer.observe(target, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title", "aria-label"] });
    return () => observer.disconnect();
  }, [booting, settings.theme, settings.language, settings.zoom]);

  async function refreshInstances() {
    const data = await window.zentrix.getBootstrap();
    setInstances(data.instances);
    setAccount(data.account);

    setAccounts(data.accounts);
    setLatestRelease(data.latestRelease);
  }

  useEffect(() => {
    let active = true;
    const removeInstallListener = window.zentrix.onInstallProgress((progress) => {
      if (!active) return;
      setInstallProgress(progress);
      if (progress.phase === "complete") {
        void refreshInstances().catch(() => undefined);
        window.setTimeout(() => {
          setInstallProgress((current) =>
            current?.instanceId === progress.instanceId ? null : current
          );
        }, 4500);
      }
    });
    const removeExitListener = window.zentrix.onGameExit((event) => {
      if (!active) return;
      setBusyInstanceId(null);
      setInstallProgress(null);
      notify(
        event.code === 0
          ? (document.documentElement.lang === "fa" ? "ماینکرفت به‌درستی بسته شد." : "Minecraft closed normally.")
          : (document.documentElement.lang === "fa" ? "ماینکرفت بسته شد. گزارش خطا را بررسی کن." : "Minecraft has closed. Check the game log if it did not exit as expected."),
        event.code === 0 ? "success" : "info"
      );
    });

    async function boot() {
      try {
        const data = await window.zentrix.getBootstrap();
        if (!active) return;
        setBootstrap(data);
        setSettings(data.settings);
        setInstances(data.instances);
        setAccount(data.account);

        setAccounts(data.accounts);
        setLocalAccountName(data.account?.name ?? "Player");
        setLatestRelease(data.latestRelease);
        setSelectedId(data.instances[0]?.id ?? null);
        applyPreferences(data.settings.theme, data.settings.language, data.settings.zoom);

        setBooting(false);
        void window.zentrix.getVersions().then((catalog) => {
          if (!active) return;
          setVersions(catalog.versions);
          setLatestRelease(catalog.latest.release);
          setCreateVersion(catalog.latest.release);
        }).catch(() => {
          if (active) notify(document.documentElement.lang === "fa" ? "در حال حاضر اتصال به موجانگ ممکن نیست؛ نسخه‌های ذخیره‌شده همچنان در دسترس‌اند." : "Could not reach Mojang right now. Your saved instances are still available.", "info");
        });
      } catch (error) {
        notify(error instanceof Error ? error.message : "ZentrixPad could not initialize.", "error");
      } finally {
        if (active) setBooting(false);
      }
    }

    void boot();
    return () => {
      active = false;
      removeInstallListener();
      removeExitListener();
    };
  }, []);

  async function openCreateDialog() {
    setCreateName(`Minecraft ${instances.length + 1}`);
    setVersionSearch("");
    if (versions.length === 0) {
      try {
        const catalog = await window.zentrix.getVersions();
        setVersions(catalog.versions);
        setLatestRelease(catalog.latest.release);
        setCreateVersion(catalog.latest.release);
      } catch (error) {
        notify(error instanceof Error ? error.message : "Could not load Minecraft versions.", "error");
        return;
      }
    } else if (!createVersion) {
      setCreateVersion(latestRelease);
    }
    setCreateOpen(true);
  }

  async function handleCreateInstance() {
    if (!createName.trim() || !createVersion) return;
    try {
      const instance = await window.zentrix.createInstance({
        name: createName.trim(),
        version: createVersion
      });
      setInstances((current) => [instance, ...current]);
      setSelectedId(instance.id);
      setCreateOpen(false);
      setPage("instances");
      notify(document.documentElement.lang === "fa" ? "نسخهٔ جدیدت آمادهٔ نصب است." : "Your new instance is ready to install.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not create the instance.", "error");
    }
  }

  async function handleLaunch(instance: InstanceConfig) {
    if (!account) {
      notify(document.documentElement.lang === "fa" ? "قبل از اجرای ماینکرفت، در تنظیمات یک حساب محلی بساز." : "Create a Local Account in Settings before launching Minecraft.", "info");
      setPage("settings");
      return;
    }
    if (busyInstanceId) return;
    setBusyInstanceId(instance.id);
    setSelectedId(instance.id);
    setInstallProgress({
      instanceId: instance.id,
      phase: "starting",
      message: instance.installed ? "Starting Minecraft…" : "Preparing first-time installation…",
      percent: 0
    });
    try {
      await window.zentrix.launchInstance(instance.id);
      notify(`Launching ${instance.name}…`, "success");
    } catch (error) {
      setBusyInstanceId(null);
      setInstallProgress(null);
      notify(error instanceof Error ? error.message : "Minecraft could not be launched.", "error");
    }
  }

  async function saveInstanceMinimum(value: number) {
    if (!selectedInstance) return;
    try {
      const updated = await window.zentrix.updateInstance({
        id: selectedInstance.id,
        patch: { minMemory: value }
      });
      setInstances((current) => current.map((item) => item.id === updated.id ? updated : item));
      setInstanceMinMemoryDraft(updated.minMemory);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update minimum memory.", "error");
      setInstanceMinMemoryDraft(selectedInstance.minMemory);
    }
  }

  async function handleRenameInstance() {
    if (!selectedInstance) return;
    const name = renameDraft.trim();
    if (name === selectedInstance.name) return;
    try {
      const updated = await window.zentrix.updateInstance({
        id: selectedInstance.id,
        patch: { name }
      });
      setInstances((current) => current.map((item) => item.id === updated.id ? updated : item));
      notify("Instance renamed.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not rename this instance.", "error");
    }
  }

  async function handleSaveInstanceJvm() {
    if (!selectedInstance || instanceJvmDraft === selectedInstance.extraJvmArgs) return;
    try {
      const updated = await window.zentrix.updateInstance({
        id: selectedInstance.id,
        patch: { extraJvmArgs: instanceJvmDraft }
      });
      setInstances((current) => current.map((item) => item.id === updated.id ? updated : item));
      notify("Instance JVM arguments saved.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save JVM arguments.", "error");
    }
  }

  async function handleDelete(instance: InstanceConfig) {
    const accepted = window.confirm(`Delete “${instance.name}” and its local game data? This cannot be undone.`);
    if (!accepted) return;
    try {
      await window.zentrix.deleteInstance(instance.id);
      setInstances((current) => current.filter((item) => item.id !== instance.id));
      if (selectedId === instance.id) {
        setSelectedId(instances.find((item) => item.id !== instance.id)?.id ?? null);
      }
      notify("Instance deleted.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not delete the instance.", "error");
    }
  }

  async function handleCreateLocalAccount() {
    setLocalAccountBusy(true);
    try {
      const nextAccount = await window.zentrix.createLocalAccount(localAccountName);
      setAccount(nextAccount);
      setAccounts((current) => [...current.filter((item) => item.id !== nextAccount.id), nextAccount]);
      setLocalAccountName(nextAccount.name);
      setAccountNameDraft(nextAccount.name);
      notify(`Local profile ${nextAccount.name} is ready.`, "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not create the Local Account.", "error");
    } finally {
      setLocalAccountBusy(false);
    }
  }

  async function handleRenameLocalAccount() {
    if (!account || !accountNameValid || accountNameDraft.trim() === account.name) return;
    const confirmed = window.confirm(t("Change the offline player identity? Existing worlds may store player data under the previous ID."));
    if (!confirmed) return;
    setAccountRenameBusy(true);
    try {
      const previousAccountId = account.id;
      const result = await window.zentrix.renameLocalAccount(accountNameDraft.trim());
      setAccount(result.account);
      setAccounts((current) => [...current.filter((item) => item.id !== previousAccountId && item.id !== result.account.id), result.account]);
      setLocalAccountName(result.account.name);
      setAccountNameDraft(result.account.name);
      const summary = `${t("Local Account name changed. Player data copied:")} ${result.migratedFiles} · ${t("Worlds scanned:")} ${result.scannedWorlds}`;
      notify(summary, result.skippedExistingFiles > 0 ? "info" : "success");
      if (result.skippedExistingFiles > 0) notify(`${result.skippedExistingFiles} ${t("existing player-data files were preserved.")}`, "info");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not change the Local Account name.", "error");
    } finally {
      setAccountRenameBusy(false);
    }
  }

  async function handleCopyAccountId() {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(account.id.replace(/^(\w{8})(\w{4})(\w{4})(\w{4})(\w{12})$/, "$1-$2-$3-$4-$5"));
      notify(t("Offline player ID copied."), "success");
    } catch {
      notify(t("Could not copy the player ID."), "error");
    }
  }

  async function handleSignOut() {
    if (!account) return;
    if (!window.confirm(t("Remove this account from ZentrixPad?"))) return;
    try {
      await window.zentrix.removeAccount(account.id);
      const data = await window.zentrix.getBootstrap();
      setAccounts(data.accounts);
      setAccount(data.account);
      setLocalAccountName(data.account?.name ?? "Player");
      setAccountNameDraft(data.account?.name ?? "Player");
      notify("You have been signed out.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not remove this account.", "error");
    }
  }

  async function handleSwitchAccount(id: string) {
    try {
      const selected = await window.zentrix.switchAccount(id);
      setAccount(selected);
      setAccountNameDraft(selected?.name ?? "Player");
      setLocalAccountName(selected?.name ?? "Player");
      notify("Active account changed.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not switch accounts.", "error");
    }
  }

  async function handleMicrosoftLogin() {
    setMicrosoftLoginBusy(true);
    try {
      const flow = await window.zentrix.startMicrosoftLogin();
      setMicrosoftLoginInfo({ code: flow.userCode, verificationUri: flow.verificationUri });
      await window.zentrix.openExternal(flow.verificationUri);
      const next = await window.zentrix.completeMicrosoftLogin(flow.sessionId);
      setAccount(next);
      setAccounts((current) => [...current.filter((item) => item.id !== next.id), next]);
      setAccountNameDraft(next.name);
      notify("Microsoft Account connected successfully.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Microsoft sign-in failed.", "error");
    } finally {
      setMicrosoftLoginBusy(false);
      setMicrosoftLoginInfo(null);
    }
  }

  async function handleImportModpack() {
    setModpackBusy(true);
    try {
      const imported = await window.zentrix.importModrinthModpack();
      if (!imported) return;
      setInstances((current) => [imported, ...current.filter((item) => item.id !== imported.id)]);
      setSelectedId(imported.id);
      setInstalledMods([]);
      setModResults([]);
      notify("Modpack imported successfully.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : t("Could not import this modpack."), "error");
    } finally {
      setModpackBusy(false);
    }
  }

  async function handleInstallModLoader(loader: ModLoaderType) {
    if (!selectedInstance) return;
    setModLoaderBusy(loader);
    try {
      const updated = await window.zentrix.installModLoader(selectedInstance.id, loader);
      setInstances((current) => current.map((item) => item.id === updated.id ? updated : item));
      setInstalledMods(await window.zentrix.getInstalledMods(updated.id));
      setModResults(await window.zentrix.searchMods(updated.id, modQuery, modSort));
      notify(`${loader} ${updated.loaderVersion} installed.`, "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : t("Could not install the loader."), "error");
    } finally {
      setModLoaderBusy(null);
    }
  }

  async function handleSearchMods() {
    if (!selectedInstance || !modLoaderReady) return;
    setModsSearchBusy(true);
    try {
      setModResults(await window.zentrix.searchMods(selectedInstance.id, modQuery.trim(), modSort));
    } catch (error) {
      notify(error instanceof Error ? error.message : t("Could not load mods."), "error");
    } finally {
      setModsSearchBusy(false);
    }
  }

  async function handleInstallMod(projectId: string) {
    if (!selectedInstance) return;
    setModActionBusy(projectId);
    try {
      setInstalledMods(await window.zentrix.installMod(selectedInstance.id, projectId));
      notify(t("Mod and required dependencies installed."), "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : t("Could not install this mod."), "error");
    } finally {
      setModActionBusy(null);
    }
  }

  async function handleRemoveMod(projectId: string) {
    if (!selectedInstance) return;
    setModActionBusy(projectId);
    try {
      setInstalledMods(await window.zentrix.removeMod(selectedInstance.id, projectId));
      notify(t("Mod removed."), "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : t("Could not remove this mod."), "error");
    } finally {
      setModActionBusy(null);
    }
  }

  async function handleUpdateAllMods() {
    if (!selectedInstance) return;
    setModsUpdateBusy(true);
    try {
      setInstalledMods(await window.zentrix.updateAllMods(selectedInstance.id));
      notify(t("All mods are up to date."), "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update mods.", "error");
    } finally {
      setModsUpdateBusy(false);
    }
  }

  async function handleSettingsSave() {
    setSettingsSaving(true);
    try {
      const saved = await window.zentrix.saveSettings(settings);
      setSettings(saved);
      applyPreferences(saved.theme, saved.language, saved.zoom);
      notify("Settings saved successfully.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save settings.", "error");
    } finally {
      setSettingsSaving(false);
    }
  }

  async function chooseGlobalJava() {
    const path = await window.zentrix.chooseJava();
    if (path) setSettings((current) => ({ ...current, javaPath: path }));
  }

  async function chooseInstanceJava() {
    if (!selectedInstance) return;
    const path = await window.zentrix.chooseJava();
    if (!path) return;
    try {
      const updated = await window.zentrix.updateInstance({
        id: selectedInstance.id,
        patch: { javaPath: path }
      });
      setInstances((current) => current.map((item) => item.id === updated.id ? updated : item));
      notify("Instance Java path updated.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update Java path.", "error");
    }
  }

  async function saveInstanceMemory(value: number) {
    if (!selectedInstance) return;
    try {
      const updated = await window.zentrix.updateInstance({
        id: selectedInstance.id,
        patch: { maxMemory: value }
      });
      setInstances((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update instance memory.", "error");
    }
  }

  function toggleTheme() {
    const theme: ThemeMode = settings.theme === "dark" ? "light" : "dark";
    const next = { ...settings, theme };
    setSettings(next);
    applyPreferences(next.theme, next.language, next.zoom);
    void window.zentrix.saveSettings(next).then(setSettings).catch(() => {
      notify("Theme could not be saved.", "error");
    });
  }

  function openTutorial() {
    setTutorialStep(0);
    setPage("home");
    setTutorialOpen(true);
  }

  function finishTutorial() {
    localStorage.setItem("zentrixpad.tutorial.completed", "1");
    setTutorialOpen(false);
  }

  useEffect(() => {
    if (!booting && localStorage.getItem("zentrixpad.tutorial.completed") !== "1") setTutorialOpen(true);
  }, [booting]);

  useEffect(() => {
    if (tutorialOpen) setPage(tutorialPages[tutorialStep] ?? "home");
  }, [tutorialOpen, tutorialStep]);

  useEffect(() => {
    if (page !== "mods" || !selectedInstance) return;
    let active = true;
    void window.zentrix.getInstalledMods(selectedInstance.id).then((mods) => {
      if (active) setInstalledMods(mods);
    }).catch((error) => {
      if (active) notify(error instanceof Error ? error.message : "Could not load mods.", "error");
    });
    if (selectedInstance.modLoader === "fabric" || selectedInstance.modLoader === "quilt") {
      void window.zentrix.searchMods(selectedInstance.id, modQuery, modSort).then((mods) => {
        if (active) setModResults(mods);
      }).catch(() => { if (active) setModResults([]); });
    } else {
      setModResults([]);
    }
    return () => { active = false; };
  }, [page, selectedId, modSort]);

  if (booting) {
    return (
      <div className="boot-screen">
        <div className="boot-mark"><Sparkles size={25} /></div>
        <div className="boot-title">ZentrixPad</div>
        <Loader2 className="spin boot-spinner" size={20} />
        <span>Preparing your workspace</span>
      </div>
    );
  }

  const greetingName = account?.name ?? "Player";
  const activeProgress = installProgress && installProgress.instanceId === selectedId
    ? installProgress
    : null;

  return (
    <div className="app-shell">
      <header className="titlebar">
        <div className="brand-lockup">
          <div className="brand-mark"><Sparkles size={18} strokeWidth={2.2} /></div>
          <span className="brand-name">Zentrix<span>Pad</span></span>
          <span className="brand-version">{bootstrap?.appVersion ?? "1.2.0"}</span>
        </div>
        <div className="titlebar-center"><span className="titlebar-dot" /> MINECRAFT JAVA LAUNCHER</div>
        <div className="window-actions">
          <button aria-label="Minimize" onClick={() => window.zentrix.minimizeWindow()}><Minus size={15} /></button>
          <button aria-label="Maximize" onClick={() => window.zentrix.toggleMaximizeWindow()}><Maximize2 size={13} /></button>
          <button aria-label="Close" className="close-window" onClick={() => window.zentrix.closeWindow()}><X size={15} /></button>
        </div>
      </header>

      <div className="workspace">
        <aside className="sidebar">
          <div className="sidebar-top">
            <div className="workspace-label">WORKSPACE</div>
            <nav className="nav-list">
              <button className={page === "home" ? "nav-item active" : "nav-item"} onClick={() => setPage("home")}>
                <Home size={17} /><span>Overview</span>
              </button>
              <button className={page === "instances" ? "nav-item active" : "nav-item"} onClick={() => setPage("instances")}>
                <Boxes size={17} /><span>Instances</span><span className="nav-count">{instances.length}</span>
              </button>
              <button className={page === "mods" ? "nav-item active" : "nav-item"} onClick={() => setPage("mods")}>
                <PackageOpen size={17} /><span>Mods</span>
              </button>
              <button className={page === "settings" ? "nav-item active" : "nav-item"} onClick={() => setPage("settings")}>
                <Settings2 size={17} /><span>Settings</span>
              </button>
            </nav>

            <div className="sidebar-divider" />
            <div className="workspace-label sidebar-section-label">YOUR INSTANCES <button onClick={openCreateDialog} aria-label="Create instance"><Plus size={14} /></button></div>
            <div className="sidebar-instances">
              {instances.slice(0, 5).map((instance) => (
                <button
                  key={instance.id}
                  className={selectedId === instance.id ? "mini-instance selected" : "mini-instance"}
                  onClick={() => { setSelectedId(instance.id); setPage("instances"); }}
                >
                  <span className="mini-cube"><Gamepad2 size={14} /></span>
                  <span className="mini-instance-copy"><strong>{instance.name}</strong><small>{instance.version}</small></span>
                  <span className={instance.installed ? "mini-status ready" : "mini-status"} />
                </button>
              ))}
              {instances.length === 0 && <div className="sidebar-empty">Your worlds start here.</div>}
              {instances.length > 5 && <button className="view-all" onClick={() => setPage("instances")}>View all {instances.length} instances <ChevronRight size={13} /></button>}
            </div>
          </div>

          <div className="sidebar-bottom">
            <button className="sidebar-guide" onClick={openTutorial}><BookOpen size={15} /> <span>Quick guide</span></button>
            <div className="sidebar-tip">
              <div className="tip-icon"><ShieldCheck size={17} /></div>
              <div><strong>Play with confidence</strong><span>Official game files. Isolated worlds.</span></div>
            </div>
            <button className="sidebar-github" onClick={() => void window.zentrix.openExternal("https://github.com/hiradFRJ/ZentrixPad")}>
              <Code2 size={15} /> <span>Project on GitHub</span><ExternalLink size={12} />
            </button>
          </div>
        </aside>

        <main className="main-content">
          <div className="main-scroll">
            <div className="page-topline">
              <div className="breadcrumb"><span>ZENTRIXPAD</span><ChevronRight size={13} /><strong>{page === "home" ? "OVERVIEW" : page === "instances" ? "INSTANCES" : page === "mods" ? "MODS" : "SETTINGS"}</strong></div>
              <div className="topline-actions">
                <button className="language-switch" title="Switch language" onClick={() => { const language: AppLanguage = settings.language === "fa" ? "en" : "fa"; const next = { ...settings, language }; setSettings(next); applyPreferences(next.theme, next.language, next.zoom); void window.zentrix.saveSettings(next).then(setSettings).catch(() => notify("Could not save settings.", "error")); }}>{settings.language === "fa" ? "EN" : "فا"}</button>
                <button className="icon-button" title="Toggle theme" onClick={toggleTheme}>{settings.theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}</button>
                <div className="topline-divider" />
                <div className="version-pill"><span /> Minecraft {latestRelease}</div>
              </div>
            </div>

            {page === "home" && (
              <section className="page-section">
                <div className="welcome-row">
                  <div>
                    <div className="eyebrow"><span className="eyebrow-line" /> YOUR ADVENTURE STARTS HERE</div>
                    <h1>{greeting()}, <span>{greetingName}</span></h1>
                    <p className="page-subtitle">A cleaner home for every Minecraft world you play.</p>
                  </div>
                  <button className="primary-button" onClick={openCreateDialog}><Plus size={17} /> New instance</button>
                </div>

                <div className="hero-card">
                  <div className="hero-glow hero-glow-one" />
                  <div className="hero-glow hero-glow-two" />
                  <div className="hero-content">
                    <div className="hero-tag"><Sparkles size={13} /> ZENTRIXPAD 1.1.0</div>
                    <h2>One launcher.<br /><span>Every adventure.</span></h2>
                    <p>Keep versions, settings and game files organized in one beautifully simple place.</p>
                    <button className="hero-button" onClick={openCreateDialog}>Create your first instance <ArrowRight size={16} /></button>
                  </div>
                  <div className="hero-art" aria-hidden="true">
                    <div className="orbit orbit-one" /><div className="orbit orbit-two" />
                    <div className="hero-cube"><div className="cube-top" /><div className="cube-left" /><div className="cube-right" /><Sparkles className="cube-spark" size={24} /></div>
                    <div className="floating-chip chip-one"><Gamepad2 size={15} /> Vanilla</div>
                    <div className="floating-chip chip-two"><ShieldCheck size={15} /> Isolated</div>
                    <div className="floating-dot dot-one" /><div className="floating-dot dot-two" />
                  </div>
                </div>

                <div className="stats-grid">
                  <div className="stat-card"><div className="stat-icon purple"><Boxes size={18} /></div><div><span>YOUR INSTANCES</span><strong>{instances.length.toString().padStart(2, "0")}</strong><small>Game profiles created</small></div></div>
                  <div className="stat-card"><div className="stat-icon green"><CheckCircle2 size={18} /></div><div><span>READY TO PLAY</span><strong>{installedCount.toString().padStart(2, "0")}</strong><small>Installed game versions</small></div></div>
                  <div className="stat-card"><div className="stat-icon blue"><ArrowDownToLine size={18} /></div><div><span>LATEST RELEASE</span><strong className="stat-version">{latestRelease}</strong><small>Official Mojang metadata</small></div></div>
                </div>

                {activeProgress && <ProgressPanel progress={activeProgress} onCancel={() => {
                  void window.zentrix.cancelInstance(activeProgress.instanceId)
                    .catch((error) => notify(error instanceof Error ? error.message : "Could not cancel this operation.", "error"));
                }} />}

                {!account && <div className="setup-callout"><div className="setup-callout-icon"><UserRound size={18} /></div><div><strong>Set up profile</strong><span>Create a player profile before your first launch.</span></div><button className="secondary-button" onClick={() => setPage("settings")}>Set up account <ChevronRight size={14} /></button></div>}

                <div className="section-heading">
                  <div><h3>Recent instances</h3><p>Jump back into a world you already know.</p></div>
                  <button className="text-button" onClick={() => setPage("instances")}>All instances <ArrowRight size={14} /></button>
                </div>
                {instances.length > 0 ? (
                  <div className="instance-grid">
                    {instances.slice(0, 3).map((instance) => (
                      <InstanceCard
                        key={instance.id}
                        instance={instance}
                        busy={busyInstanceId === instance.id}
                        onSelect={() => { setSelectedId(instance.id); setPage("instances"); }}
                        onLaunch={() => void handleLaunch(instance)}
                      />
                    ))}
                  </div>
                ) : (
                  <EmptyState onCreate={openCreateDialog} />
                )}
              </section>
            )}

            {page === "instances" && (
              <section className="page-section">
                <div className="welcome-row compact">
                  <div><div className="eyebrow"><span className="eyebrow-line" /> YOUR GAME LIBRARY</div><h1>Instances <span className="title-count">{instances.length}</span></h1><p className="page-subtitle">Every profile gets its own saves, settings and game configuration.</p></div>
                  <button className="primary-button" onClick={openCreateDialog}><Plus size={17} /> Create instance</button>
                </div>

                {activeProgress && <ProgressPanel progress={activeProgress} onCancel={() => {
                  void window.zentrix.cancelInstance(activeProgress.instanceId)
                    .catch((error) => notify(error instanceof Error ? error.message : "Could not cancel this operation.", "error"));
                }} />}

                {instances.length > 0 ? (
                  <div className="instances-layout">
                    <div className="instance-list-panel">
                      <div className="list-panel-heading"><span>ALL INSTANCES</span><span>{instances.length} TOTAL</span></div>
                      {instances.map((instance) => (
                        <button key={instance.id} className={selectedId === instance.id ? "instance-row selected" : "instance-row"} onClick={() => setSelectedId(instance.id)}>
                          <div className="instance-row-icon"><Gamepad2 size={19} /></div>
                          <div className="instance-row-copy"><strong>{instance.name}</strong><span>{instance.version} · {instance.versionType}</span></div>
                          <div className={instance.installed ? "status-tag ready-tag" : "status-tag"}>{instance.installed ? "READY" : "NOT INSTALLED"}</div>
                          <ChevronRight size={15} className="row-chevron" />
                        </button>
                      ))}
                    </div>
                    <div className="instance-detail-panel">
                      {selectedInstance ? (
                        <>
                          <div className="detail-top">
                            <div className="detail-icon"><Gamepad2 size={27} /></div>
                            <div className="detail-title"><span>SELECTED INSTANCE</span><div className="detail-name-edit"><input aria-label="Instance name" value={renameDraft} maxLength={32} onChange={(event) => setRenameDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void handleRenameInstance(); if (event.key === "Escape") setRenameDraft(selectedInstance.name); }} /><button title="Save instance name" onClick={() => void handleRenameInstance()} disabled={!renameDraft.trim() || renameDraft.trim() === selectedInstance.name}><Check size={13} /></button></div><p>Minecraft {selectedInstance.version}</p></div>
                            <button className="more-button" title="Delete instance" onClick={() => void handleDelete(selectedInstance)}><MoreHorizontal size={19} /></button>
                          </div>
                          <div className="detail-status-line"><span className={selectedInstance.installed ? "status-dot ready" : "status-dot"} />{selectedInstance.installed ? "Installed and ready to play" : "Game files will be installed on first launch"}</div>
                          <div className="detail-stats">
                            <div><span>CREATED</span><strong>{formatDate(selectedInstance.createdAt)}</strong></div>
                            <div><span>LAST PLAYED</span><strong>{formatDate(selectedInstance.lastPlayedAt)}</strong></div>
                          </div>
                          <div className="detail-divider" />
                          <div className="detail-section-title"><SlidersHorizontal size={15} /> Instance settings</div>
                          <label className="field-label">Java executable</label>
                          <div className="path-field"><span>{selectedInstance.javaPath || "Use global Java / system PATH"}</span><button onClick={() => void chooseInstanceJava()}><FolderOpen size={15} /> Browse</button></div>
                          <div className="memory-row"><label className="field-label">Minimum memory</label><strong>{instanceMinMemoryDraft} MB</strong></div>
                          <input className="range-input" type="range" min="512" max={Math.max(512, selectedInstance.maxMemory - 256)} step="256" value={Math.min(instanceMinMemoryDraft, Math.max(512, selectedInstance.maxMemory - 256))} onChange={(event) => setInstanceMinMemoryDraft(Number(event.target.value))} onMouseUp={(event) => void saveInstanceMinimum(Number((event.target as HTMLInputElement).value))} onTouchEnd={(event) => void saveInstanceMinimum(Number((event.target as HTMLInputElement).value))} />
                          <div className="memory-row memory-row-max"><label className="field-label">Maximum memory</label><strong>{selectedInstance.maxMemory} MB</strong></div>
                          <input className="range-input" type="range" min={Math.max(1024, selectedInstance.minMemory + 256)} max="16384" step="512" value={selectedInstance.maxMemory} onChange={(event) => {
                            const value = Number(event.target.value);
                            setInstances((current) => current.map((item) => item.id === selectedInstance.id ? { ...item, maxMemory: value } : item));
                          }} onMouseUp={(event) => void saveInstanceMemory(Number((event.target as HTMLInputElement).value))} onTouchEnd={(event) => void saveInstanceMemory(Number((event.target as HTMLInputElement).value))} />
                          <p className="field-hint">Memory is reserved for Minecraft when it starts.</p>
                          <label className="field-label instance-jvm-label">Additional JVM arguments</label>
                          <textarea className="detail-jvm-textarea" rows={2} value={instanceJvmDraft} onChange={(event) => setInstanceJvmDraft(event.target.value)} onBlur={() => void handleSaveInstanceJvm()} placeholder="-XX:+UseG1GC" />
                          <p className="field-hint">One JVM argument per line. This instance overrides the global default.</p>
                          <div className="detail-actions">
                            <button className="primary-button launch-detail" onClick={() => void handleLaunch(selectedInstance)} disabled={busyInstanceId !== null}>{busyInstanceId === selectedInstance.id ? <Loader2 className="spin" size={16} /> : <Play size={16} fill="currentColor" />} {selectedInstance.installed ? "Play now" : "Install & play"}</button>
                            <button className="secondary-button" onClick={() => void window.zentrix.openInstanceFolder(selectedInstance.id).catch((error) => notify(error.message, "error"))}><FolderOpen size={16} /> Open folder</button>
                          </div>
                        </>
                      ) : <div className="detail-placeholder"><Boxes size={25} /><strong>Select an instance</strong><span>Choose an instance to see its settings and actions.</span></div>}
                    </div>
                  </div>
                ) : <EmptyState onCreate={openCreateDialog} />}
              </section>
            )}

            {page === "mods" && (
              <section className="page-section">
                <div className="welcome-row compact">
                  <div>
                    <div className="eyebrow"><span className="eyebrow-line" /> MODRINTH MOD LIBRARY</div>
                    <h1>Mod Installer</h1>
                    <p className="page-subtitle">Browse and install compatible mods for this game profile.</p>
                  </div>
                  <div className="mods-instance-select">
                    <button className="secondary-button" onClick={() => void handleImportModpack()} disabled={modpackBusy}>
                      {modpackBusy ? <Loader2 size={14} className="spin" /> : <PackageOpen size={14} />} Import Modrinth modpack
                    </button>
                    <label className="field-label">Choose an instance</label>
                    <select className="number-input" value={selectedId ?? ""} onChange={(event) => setSelectedId(event.target.value || null)}>
                      <option value="" disabled>Select an instance</option>
                      {instances.map((instance) => <option key={instance.id} value={instance.id}>{instance.name} · {instance.version}</option>)}
                    </select>
                  </div>
                </div>

                {!selectedInstance ? (
                  <EmptyState onCreate={openCreateDialog} />
                ) : !modLoaderReady ? (
                  <div className="loader-setup-card">
                    <div className="loader-setup-symbol"><PackageOpen size={27} /></div>
                    <div className="eyebrow"><span className="eyebrow-line" /> MOD SUPPORT SETUP</div>
                    <h2>Choose a mod loader</h2>
                    <p>Choose Fabric, Quilt, Forge, or NeoForge to enable compatible mods.</p>
                    <div className="loader-choice-grid">
                      <button className="loader-choice" onClick={() => void handleInstallModLoader("fabric")} disabled={modLoaderBusy !== null}>
                        <span className="loader-choice-icon fabric-mark">F</span>
                        <span><strong>Fabric</strong><small>Recommended · large mod ecosystem</small></span>
                        {modLoaderBusy === "fabric" ? <Loader2 className="spin" size={17} /> : <ArrowRight size={17} />}
                      </button>
                      <button className="loader-choice" onClick={() => void handleInstallModLoader("quilt")} disabled={modLoaderBusy !== null}>
                        <span className="loader-choice-icon quilt-mark">Q</span>
                        <span><strong>Quilt</strong><small>Lightweight · Fabric-compatible projects</small></span>
                        {modLoaderBusy === "quilt" ? <Loader2 className="spin" size={17} /> : <ArrowRight size={17} />}
                      </button>
                      <button className="loader-choice" onClick={() => void handleInstallModLoader("forge")} disabled={modLoaderBusy !== null}>
                        <span className="loader-choice-icon forge-mark">F</span>
                        <span><strong>Forge</strong><small>Classic mod loader · broad compatibility</small></span>
                        {modLoaderBusy === "forge" ? <Loader2 className="spin" size={17} /> : <ArrowRight size={17} />}
                      </button>
                      <button className="loader-choice" onClick={() => void handleInstallModLoader("neoforge")} disabled={modLoaderBusy !== null}>
                        <span className="loader-choice-icon neoforge-mark">N</span>
                        <span><strong>NeoForge</strong><small>Modern Forge ecosystem</small></span>
                        {modLoaderBusy === "neoforge" ? <Loader2 className="spin" size={17} /> : <ArrowRight size={17} />}
                      </button>
                    </div>
                    <p className="field-hint">A different loader requires a separate instance. Existing saves and settings stay in this instance.</p>
                  </div>
                ) : (
                  <>
                    <div className="mods-toolbar">
                      <div className="mods-profile-status">
                        <span className="loader-status-dot" />
                        <div><strong>{selectedInstance.name}</strong><small>Minecraft {selectedInstance.version} · {selectedInstance.modLoader} {selectedInstance.loaderVersion}</small></div>
                        <span className="auto-version-pill">AUTO VERSION</span>
                      </div>
                      <form className="mod-search-form" onSubmit={(event) => { event.preventDefault(); void handleSearchMods(); }}>
                        <div className="mod-search-input"><Search size={16} /><input value={modQuery} onChange={(event) => setModQuery(event.target.value)} placeholder="Search mods by name…" /></div>
                        <select className="mod-sort-select" aria-label="Sort mods" value={modSort} onChange={(event) => setModSort(event.target.value as ModSearchSort)}>
                          <option value="relevance">Relevance</option><option value="downloads">Most downloaded</option><option value="newest">Newest</option><option value="updated">Recently updated</option>
                        </select>
                        <button className="primary-button" type="submit" disabled={modsSearchBusy}>{modsSearchBusy ? <Loader2 className="spin" size={15} /> : <Search size={15} />} Search</button>
                      </form>
                    </div>
                    <div className="mods-info-row">
                      <span><CheckCircle2 size={14} /> Auto version matching</span>
                      <p>Automatically selects the newest build compatible with this Minecraft version and loader.</p>
                      <button className="secondary-button" onClick={() => void handleUpdateAllMods()} disabled={modsUpdateBusy || installedMods.length === 0}>
                        {modsUpdateBusy ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />} Update all
                      </button>
                    </div>
                    <div className="mods-workspace">
                      <section className="installed-mods-panel">
                        <div className="mods-panel-heading"><div><h3>Installed mods</h3><span>{installedMods.length} {t("installed")}</span></div><PackageOpen size={18} /></div>
                        {installedMods.length === 0 ? (
                          <div className="mods-empty"><Boxes size={24} /><strong>No mods installed yet.</strong><span>Search Modrinth and add your first compatible mod.</span></div>
                        ) : installedMods.map((mod) => (
                          <div className="installed-mod-row" key={mod.projectId}>
                            <div className="installed-mod-icon"><PackageOpen size={16} /></div>
                            <div className="installed-mod-copy"><strong>{mod.title}</strong><small>{mod.versionNumber}</small></div>
                            <button className="remove-mod-button" title="Remove" onClick={() => void handleRemoveMod(mod.projectId)} disabled={modActionBusy !== null}>{modActionBusy === mod.projectId ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}</button>
                          </div>
                        ))}
                      </section>
                      <section className="mod-browser-panel">
                        <div className="mods-panel-heading"><div><h3>Search results</h3><span>{modResults.length} {t("compatible projects")}</span></div><span className="modrinth-badge">Modrinth</span></div>
                        {modResults.length === 0 ? (
                          <div className="mods-empty"><Search size={24} /><strong>No mods found. Try another search.</strong><span>Only compatible versions for this instance are displayed.</span></div>
                        ) : (
                          <div className="mod-results-grid">
                            {modResults.map((mod) => {
                              const alreadyInstalled = installedModIds.has(mod.project_id);
                              return (
                                <article className="mod-card" key={mod.project_id}>
                                  {mod.icon_url ? <img className="mod-card-icon" src={mod.icon_url} alt="" /> : <div className="mod-card-icon mod-card-icon-fallback"><PackageOpen size={20} /></div>}
                                  <div className="mod-card-main">
                                    <div className="mod-card-title"><h4>{mod.title}</h4><span>{mod.downloads.toLocaleString()} downloads</span></div>
                                    <p>{mod.description}</p>
                                    <div className="mod-card-meta"><span>{mod.author}</span><span>{selectedInstance.modLoader}</span></div>
                                    <div className="mod-card-actions">
                                      <button className="text-button" onClick={() => void window.zentrix.openExternal(`https://modrinth.com/mod/${mod.slug}`)}>View on Modrinth <ExternalLink size={12} /></button>
                                      <button className={alreadyInstalled ? "secondary-button" : "play-button"} disabled={alreadyInstalled || modActionBusy !== null} onClick={() => void handleInstallMod(mod.project_id)}>
                                        {modActionBusy === mod.project_id ? <Loader2 className="spin" size={14} /> : alreadyInstalled ? <Check size={14} /> : <Plus size={14} />}
                                        {alreadyInstalled ? "Installed" : "Install"}
                                      </button>
                                    </div>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    </div>
                  </>
                )}
              </section>
            )}

            {page === "settings" && (
              <section className="page-section">
                <div className="welcome-row compact"><div><div className="eyebrow"><span className="eyebrow-line" /> MAKE IT YOURS</div><h1>Settings</h1><p className="page-subtitle">Tune ZentrixPad to your computer and the way you play.</p></div></div>
                <div className="settings-layout">
                  <div className="settings-card">
                    <div className="settings-card-heading"><div className="settings-card-icon"><Sun size={18} /></div><div><h3>Appearance</h3><p>Choose the look that feels right.</p></div></div>
                    <div className="theme-choices">
                      <button className={settings.theme === "dark" ? "theme-choice chosen" : "theme-choice"} onClick={() => { setSettings((current) => ({ ...current, theme: "dark" })); applyPreferences("dark", settings.language, settings.zoom); }}><div className="theme-preview dark-preview"><div /><div /><div /></div><span>Dark mode</span>{settings.theme === "dark" && <Check size={15} />}</button>
                      <button className={settings.theme === "light" ? "theme-choice chosen" : "theme-choice"} onClick={() => { setSettings((current) => ({ ...current, theme: "light" })); applyPreferences("light", settings.language, settings.zoom); }}><div className="theme-preview light-preview"><div /><div /><div /></div><span>Light mode</span>{settings.theme === "light" && <Check size={15} />}</button>
                    </div>
                  </div>

                  <div className="settings-card">
                    <div className="settings-card-heading"><div className="settings-card-icon purple"><SlidersHorizontal size={18} /></div><div><h3>Language & zoom</h3><p>Choose your interface language and comfortable size.</p></div></div>
                    <label className="field-label">Language</label>
                    <div className="theme-choices language-choices">
                      <button className={settings.language === "en" ? "theme-choice chosen" : "theme-choice"} onClick={() => { const next = { ...settings, language: "en" as AppLanguage }; setSettings(next); applyPreferences(next.theme, next.language, next.zoom); }}><span className="language-badge">EN</span><span>English</span>{settings.language === "en" && <Check size={15} />}</button>
                      <button className={settings.language === "fa" ? "theme-choice chosen" : "theme-choice"} onClick={() => { const next = { ...settings, language: "fa" as AppLanguage }; setSettings(next); applyPreferences(next.theme, next.language, next.zoom); }}><span className="language-badge">فا</span><span>فارسی</span>{settings.language === "fa" && <Check size={15} />}</button>
                    </div>
                    <div className="memory-row zoom-row"><label className="field-label">Interface zoom</label><strong>{settings.zoom}%</strong></div>
                    <input className="range-input zoom-range" type="range" min="80" max="125" step="5" value={settings.zoom} onChange={(event) => { const zoom = Number(event.target.value); const next = { ...settings, zoom }; setSettings(next); applyPreferences(next.theme, next.language, next.zoom); }} />
                    <div className="zoom-scale"><span>80%</span><button className="text-button" onClick={() => { const next = { ...settings, zoom: 100 }; setSettings(next); applyPreferences(next.theme, next.language, next.zoom); }}>Reset</button><span>125%</span></div>
                  </div>

                  <div className="settings-card">
                    <div className="settings-card-heading"><div className="settings-card-icon blue"><Cpu size={18} /></div><div><h3>Java & memory</h3><p>Global defaults for newly created instances.</p></div></div>
                    <label className="field-label">Java executable path</label>
                    <div className="path-field"><span>{settings.javaPath || "Automatically detect Java from PATH"}</span><button onClick={() => void chooseGlobalJava()}><FolderOpen size={15} /> Browse</button></div>
                    <div className="two-fields">
                      <div><label className="field-label">Minimum RAM (MB)</label><input className="number-input" type="number" min="512" max="16384" step="256" value={settings.minMemory} onChange={(event) => setSettings((current) => ({ ...current, minMemory: Number(event.target.value) }))} /></div>
                      <div><label className="field-label">Maximum RAM (MB)</label><input className="number-input" type="number" min="1024" max="32768" step="512" value={settings.maxMemory} onChange={(event) => setSettings((current) => ({ ...current, maxMemory: Number(event.target.value) }))} /></div>
                    </div>
                    <div className="field-hint">The maximum must be at least 256 MB above the minimum. Changes apply as defaults to new instances.</div>
                  </div>

                  <div className="settings-card">
                    <div className="settings-card-heading"><div className="settings-card-icon purple"><Terminal size={18} /></div><div><h3>Advanced JVM arguments</h3><p>Optional flags, one argument per line.</p></div></div>
                    <textarea className="jvm-textarea" rows={4} value={settings.extraJvmArgs} onChange={(event) => setSettings((current) => ({ ...current, extraJvmArgs: event.target.value }))} placeholder="-XX:+UseG1GC&#10;-XX:MaxGCPauseMillis=50" />
                    <div className="field-hint">Only use JVM options you understand. Invalid arguments can prevent the game from starting.</div>
                  </div>

                  <div className="settings-card account-settings">
                    <div className="settings-card-heading"><div className="settings-card-icon green"><UserRound size={18} /></div><div><h3>Accounts</h3><p>Create multiple local profiles or connect more than one Microsoft account.</p></div></div>
                    {accounts.length > 0 && (
                      <div className="account-switcher">
                        <label className="field-label">Saved accounts</label>
                        <select className="number-input" value={account?.id ?? ""} onChange={(event) => void handleSwitchAccount(event.target.value)}>
                          {accounts.map((saved) => <option key={saved.id} value={saved.id}>{saved.name} · {saved.type === "local" ? "Local" : "Microsoft"}</option>)}
                        </select>
                      </div>
                    )}
                    {account ? (
                      <div className="local-account-active">
                        <div className="account-avatar account-avatar-large">{account.name.slice(0, 1).toUpperCase()}</div>
                        <div className="local-account-active-main">
                          <div className="local-account-description">
                            <strong>{account.type === "local" ? "Active Local Account" : "Active Microsoft Account"} <span className="account-mode-pill">{account.type === "local" ? "OFFLINE PROFILE" : "MICROSOFT PROFILE"}</span></strong>
                            <span>{account.type === "local" ? "Offline profile · This device only" : "Official Microsoft profile"}</span>
                          </div>
                          {account.type === "local" ? (
                            <>
                              <div className="account-id-row"><span><small>Offline player ID</small><code>{account.id.replace(/^(\w{8})(\w{4})(\w{4})(\w{4})(\w{12})$/, "$1-$2-$3-$4-$5")}</code></span><button className="text-button" onClick={() => void handleCopyAccountId()}><Copy size={13} /> Copy ID</button></div>
                              <div className="local-account-controls account-edit-controls">
                                <input className="number-input" type="text" autoComplete="off" maxLength={16} value={accountNameDraft} onChange={(event) => setAccountNameDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void handleRenameLocalAccount(); }} />
                                <button className="secondary-button" disabled={accountRenameBusy || !accountNameValid || accountNameDraft.trim() === account.name} onClick={() => void handleRenameLocalAccount()}>
                                  {accountRenameBusy ? <Loader2 size={15} className="spin" /> : <Check size={15} />} Save name
                                </button>
                                <button className="secondary-button danger-outline" onClick={() => void handleSignOut()}>Remove account</button>
                              </div>
                            </>
                          ) : (
                            <div className="local-account-controls account-edit-controls">
                              <button className="secondary-button danger-outline" onClick={() => void handleSignOut()}>Remove account</button>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="local-account-description"><strong>No active account</strong><span>Select or add an account before launching Minecraft.</span></div>
                    )}
                    <div className="account-add-grid">
                      <div className="local-account-form">
                        <div className="local-account-description"><strong>Add Local Account</strong><span>Use 3–16 letters, numbers, or underscores.</span></div>
                        <div className="local-account-controls">
                          <input className="number-input" type="text" autoComplete="off" maxLength={16} value={localAccountName} onChange={(event) => setLocalAccountName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && localAccountNameValid) void handleCreateLocalAccount(); }} placeholder="PlayerName" />
                          <button className="secondary-button" disabled={localAccountBusy || !localAccountNameValid} onClick={() => void handleCreateLocalAccount()}>
                            {localAccountBusy ? <Loader2 size={15} className="spin" /> : <Plus size={15} />} Add Local Account
                          </button>
                        </div>
                        <div className="account-name-footer"><span>{localAccountName.trim().length}/16</span><span>{localAccountNameValid && localAccountName.trim().length > 0 ? "Player name is valid." : "Use 3–16 English letters, numbers or underscores."}</span></div>
                        {localAccountName.length > 0 && !localAccountNameValid && <p className="account-validation">Player names must be 3–16 letters, numbers, or underscores.</p>}
                      </div>
                      <div className="microsoft-account-panel">
                        <div className="local-account-description"><strong>Add Microsoft Account</strong><span>Use your Microsoft account to sign in securely.</span></div>
                        <button className="secondary-button microsoft-login-button" disabled={microsoftLoginBusy} onClick={() => void handleMicrosoftLogin()}>
                          {microsoftLoginBusy ? <Loader2 size={15} className="spin" /> : <UserRound size={15} />} Sign in with Microsoft
                        </button>
                        {microsoftLoginInfo && (
                          <div className="microsoft-device-code">
                            <small>Open the Microsoft sign-in page and enter this code:</small>
                            <strong>{microsoftLoginInfo.code}</strong>
                            <button className="text-button" onClick={() => void window.zentrix.openExternal(microsoftLoginInfo.verificationUri)}>Open Microsoft sign-in page <ExternalLink size={12} /></button>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="field-hint local-account-note">Accounts are stored on this device. Microsoft refresh credentials are encrypted by the operating system.</div>
                    {account?.type === "local" && <div className="account-identity-warning"><ShieldCheck size={15} /><span>When you rename a Local Account, ZentrixPad copies player data (inventory, statistics and advancements) to the new ID and keeps the original files as a backup.</span></div>}
                  </div>

                  <div className="settings-footer"><span><ShieldCheck size={14} /> Your profile is stored locally on this device.</span><button className="primary-button" onClick={() => void handleSettingsSave()} disabled={settingsSaving}>{settingsSaving ? <Loader2 size={16} className="spin" /> : <Check size={16} />} Save settings</button></div>
                </div>
              </section>
            )}

            <footer className="app-footer"><span>ZENTRIXPAD <b>{bootstrap?.appVersion ?? "1.1.0"}</b></span><span>Independent community project · Not affiliated with Mojang or Microsoft</span><button onClick={() => void window.zentrix.openExternal("https://github.com/hiradFRJ/ZentrixPad")}>Help & feedback <ExternalLink size={12} /></button></footer>
          </div>
        </main>
      </div>

      {createOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateOpen(false); }}>
          <div className="create-modal">
            <div className="modal-heading"><div className="modal-icon"><Plus size={19} /></div><button className="icon-button" aria-label="Close" onClick={() => setCreateOpen(false)}><X size={18} /></button></div>
            <div className="eyebrow"><span className="eyebrow-line" /> NEW GAME PROFILE</div>
            <h2>Create an instance</h2><p>Give this world a name and choose the Minecraft version to install.</p>
            <label className="field-label">Instance name</label>
            <input className="modal-input" autoFocus maxLength={32} value={createName} onChange={(event) => setCreateName(event.target.value)} placeholder="My Minecraft world" />
            <div className="field-label version-label">Minecraft version</div>
            <div className="version-filter">
              <button className={versionFilter === "release" ? "chosen" : ""} onClick={() => setVersionFilter("release")}>Releases</button>
              <button className={versionFilter === "snapshot" ? "chosen" : ""} onClick={() => setVersionFilter("snapshot")}>Snapshots</button>
              <button className={versionFilter === "all" ? "chosen" : ""} onClick={() => setVersionFilter("all")}>All</button>
            </div>
            <div className="version-search"><Search size={15} /><input value={versionSearch} onChange={(event) => setVersionSearch(event.target.value)} placeholder="Search versions…" /></div>
            <div className="version-list">
              {filteredVersions.length > 0 ? filteredVersions.map((version) => (
                <button key={version.id} className={createVersion === version.id ? "version-option selected" : "version-option"} onClick={() => setCreateVersion(version.id)}>
                  <span className="version-option-icon"><Gamepad2 size={15} /></span><span><strong>{version.id}</strong><small>{version.type} · {formatDate(version.releaseTime)}</small></span>{createVersion === version.id && <Check size={16} />}
                </button>
              )) : <div className="version-none">No matching versions found.</div>}
            </div>
            <div className="modal-actions"><button className="secondary-button" onClick={() => setCreateOpen(false)}>Cancel</button><button className="primary-button" disabled={!createName.trim() || !createVersion} onClick={() => void handleCreateInstance()}>Create instance <ArrowRight size={15} /></button></div>
            <div className="modal-footnote"><ShieldCheck size={13} /> Version metadata is provided by Mojang's official manifest.</div>
          </div>
        </div>
      )}

      {tutorialOpen && (
        <div className="tutorial-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) finishTutorial(); }}>
          <section className="tutorial-modal" role="dialog" aria-modal="true" aria-labelledby="tutorial-title">
            <div className="tutorial-modal-top"><div className="tutorial-brand"><BookOpen size={16} /><span>QUICK START GUIDE</span></div><button className="icon-button" aria-label="Close guide" onClick={finishTutorial}><X size={17} /></button></div>
            <div className="tutorial-progress"><div style={{ width: `${((tutorialStep + 1) / 5) * 100}%` }} /></div>
            <div className="tutorial-step-label">STEP {tutorialStep + 1} OF 5</div>
            <div className="tutorial-illustration"><BookOpen size={30} /><span>0{tutorialStep + 1}</span></div>
            <h2 id="tutorial-title">{["Welcome to ZentrixPad", "Create your first game instance", "Manage your instances", "Create a Local Account", "Personalize your launcher"][tutorialStep]}</h2>
            <p>{[
              "Your launcher home shows your game profiles, installation status and the fastest way to start playing.",
              "An instance is a separate Minecraft setup. You can keep different game versions and saves safely separated.",
              "Choose a version to rename it, adjust memory, select Java or open its game folder.",
              "Before launching, open Settings and choose a player name. This is an offline profile, not a Microsoft account.",
              "Switch between Persian and English, choose Light or Dark mode, and set a comfortable interface zoom."
            ][tutorialStep]}</p>
            <div className="tutorial-dots">{[0,1,2,3,4].map((step) => <span key={step} className={tutorialStep === step ? "active" : ""} />)}</div>
            <div className="tutorial-actions"><button className="text-button" onClick={tutorialStep === 0 ? finishTutorial : () => setTutorialStep((current) => Math.max(0, current - 1))}>{tutorialStep === 0 ? "Skip guide" : "Back"}</button><button className="primary-button" onClick={() => tutorialStep === 4 ? finishTutorial() : setTutorialStep((current) => Math.min(4, current + 1))}>{tutorialStep === 4 ? "Finish guide" : "Next step"} <ArrowRight size={15} /></button></div>
          </section>
        </div>
      )}

      {toast && <div className={`toast toast-${toast.type}`}>{toast.type === "success" ? <CheckCircle2 size={17} /> : toast.type === "error" ? <AlertCircle size={17} /> : <CircleHelp size={17} />}<span>{toast.message}</span><button onClick={() => setToast(null)}><X size={14} /></button></div>}
    </div>
  );
}

function ProgressPanel({ progress, onCancel }: { progress: InstallProgress; onCancel: () => void }) {
  return (
    <div className="progress-panel">
      <div className="progress-icon"><Loader2 size={17} className="spin" /></div>
      <div className="progress-copy"><strong>{progress.message}</strong><span>{progress.phase.toUpperCase()} · ZentrixPad is preparing your game</span><div className="progress-track"><div style={{ width: `${progress.percent}%` }} /></div></div>
      <strong className="progress-percent">{progress.percent}%</strong>
      <button className="progress-cancel" onClick={onCancel}>{progress.phase === "started" ? "Stop game" : "Cancel"}</button>
    </div>
  );
}

function InstanceCard({
  instance,
  busy,
  onSelect,
  onLaunch
}: {
  instance: InstanceConfig;
  busy: boolean;
  onSelect: () => void;
  onLaunch: () => void;
}) {
  return (
    <div className="instance-card">
      <div className="instance-card-top"><div className="instance-cover"><div className="cover-grid" /><Gamepad2 size={27} /></div><span className={instance.installed ? "card-status ready-tag" : "card-status"}>{instance.installed ? "INSTALLED" : "NEW"}</span></div>
      <div className="instance-card-body"><div className="instance-card-kicker">MINECRAFT JAVA</div><h4>{instance.name}</h4><p>Version {instance.version} <span>·</span> {formatDate(instance.lastPlayedAt)}</p><div className="instance-card-actions"><button className="secondary-button" onClick={onSelect}>Manage <ChevronRight size={14} /></button><button className="play-button" onClick={onLaunch} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : <Play size={15} fill="currentColor" />}{instance.installed ? "Play" : "Install"}</button></div></div>
    </div>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="empty-state"><div className="empty-graphic"><Boxes size={29} /></div><h3>Nothing here. Yet.</h3><p>Create your first instance and ZentrixPad will keep its files and settings neatly organized.</p><button className="primary-button" onClick={onCreate}><Plus size={16} /> Create your first instance</button></div>
  );
}

export default App;
