"use client";

import {
  BriefcaseBusiness,
  Building2,
  Globe2,
  Home,
  Inbox,
  LayoutGrid,
  Settings,
  Trophy,
  UserRoundSearch,
  Users,
  type LucideIcon,
} from "lucide-react";
import styles from "./fm-experience.module.css";

export type V6NavItem = { label: string; icon: LucideIcon };
export type V6Group = { label: string; icon: LucideIcon; items: V6NavItem[] };

// The menu and area search share this small list. Internal decision screens
// such as press conferences are opened by Continue or an inbox action instead.
export const FM_GROUPS: V6Group[] = [
  {
    label: "Início",
    icon: Home,
    items: [
      { label: "Visão geral", icon: Home },
      { label: "Caixa de entrada", icon: Inbox },
      { label: "Mundo", icon: Globe2 },
    ],
  },
  { label: "Elenco", icon: Users, items: [{ label: "Elenco", icon: Users }] },
  { label: "Táticas", icon: LayoutGrid, items: [{ label: "Táticas", icon: LayoutGrid }] },
  { label: "Mercado", icon: UserRoundSearch, items: [{ label: "Mercado", icon: UserRoundSearch }] },
  { label: "Competições", icon: Trophy, items: [{ label: "Competições", icon: Trophy }] },
  {
    label: "Clube",
    icon: Building2,
    items: [
      { label: "Clube", icon: Building2 },
      { label: "Configurações", icon: Settings },
    ],
  },
  { label: "Carreira", icon: BriefcaseBusiness, items: [{ label: "Carreira", icon: BriefcaseBusiness }] },
];

export const FM_MOBILE_PRIMARY = ["Visão geral", "Elenco", "Táticas", "Mercado"] as const;

export function FmSidebarNav({
  active,
  onNavigate,
  pendingEvents = 0,
}: {
  active: string;
  onNavigate: (screen: string) => void;
  pendingEvents?: number;
}) {
  const owner = FM_GROUPS.find((group) => group.items.some((item) => item.label === active)) ?? FM_GROUPS[0];

  return (
    <div className={styles.navShell}>
      <div className={styles.primaryNav} aria-label="Áreas do clube">
        {FM_GROUPS.map((group) => {
          const Icon = group.icon;
          const selected = group.label === owner.label;
          return (
            <button
              key={group.label}
              className={selected ? styles.primaryActive : ""}
              onClick={() => onNavigate(group.items[0].label)}
              aria-current={selected ? "page" : undefined}
              title={group.label}
            >
              <Icon size={17} />
              <span>{group.label}</span>
            </button>
          );
        })}
      </div>
      <div className={styles.secondaryNav} aria-label={`Atalhos de ${owner.label}`}>
        <small>{owner.label.toUpperCase()}</small>
        {owner.items.map((item) => {
          const Icon = item.icon;
          const count = item.label === "Caixa de entrada" ? pendingEvents : 0;
          return (
            <button
              key={item.label}
              className={active === item.label ? styles.secondaryActive : ""}
              onClick={() => onNavigate(item.label)}
              aria-current={active === item.label ? "page" : undefined}
            >
              <Icon size={16} />
              <span>{item.label}</span>
              {count > 0 && <i>{Math.min(99, count)}</i>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function FmMobileMenu({
  active,
  onNavigate,
  pendingEvents = 0,
  onClose,
}: {
  active: string;
  onNavigate: (screen: string) => void;
  pendingEvents?: number;
  onClose: () => void;
}) {
  return (
    <div className={styles.mobileGroups}>
      {FM_GROUPS.map((group) => {
        const GroupIcon = group.icon;
        const items = group.items.filter((item) => !FM_MOBILE_PRIMARY.includes(item.label as (typeof FM_MOBILE_PRIMARY)[number]));
        if (items.length === 0) return null;
        return (
          <section key={group.label}>
            <header>
              <GroupIcon size={15} />
              <b>{group.label}</b>
            </header>
            <div>
              {items.map((item) => {
                const Icon = item.icon;
                const count = item.label === "Caixa de entrada" ? pendingEvents : 0;
                return (
                  <button
                    key={item.label}
                    className={active === item.label ? styles.mobileGroupActive : ""}
                    onClick={() => {
                      onNavigate(item.label);
                      onClose();
                    }}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                    {count > 0 && <i>{Math.min(99, count)}</i>}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
