'use client'
import React, { useState, useContext } from 'react';
import SideBar, { SideBarMenuItem } from './SideBar';
// TODO: Create UserProfileDropdown component
// import UserProfileDropdown from '@/shared/components/ui/TopBar/UserProfileDropdown';

interface TopBarProps {
  title: string;
  logoSrc: string;
  menuItems: SideBarMenuItem[]; // Use SideBarMenuItem for consistency with SideBar
  showUserButton?: boolean;
  userName?: string;            // login name, prefixed with @ when displayed
  firstName?: string;           // persona first name
  lastName?: string;            // persona last name
  onOpenChangePassword?: () => void;
}

interface SideBarControl {
  open: () => void;
  close: () => void;
  isOpen: boolean;
  expanded: Record<string, boolean>;
  setExpanded: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
}

const SideBarContext = React.createContext<SideBarControl>({
  open: () => {},
  close: () => {},
  isOpen: false,
  expanded: {},
  setExpanded: () => {},
});

export function useSideBar() {
  return useContext(SideBarContext);
}

const TopBar: React.FC<TopBarProps & { className?: string }> = ({
  title,
  logoSrc,
  menuItems = [],
  showUserButton = false,
  userName,
  firstName,
  lastName,
  onOpenChangePassword,
  className = ""
}) => {
  const [showSidebar, setShowSidebar] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState<Record<string, boolean>>({});

  const resolvedUserName = [firstName, lastName]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .join(' ')
    .trim() || (typeof userName === 'string' ? userName.trim() : '');

  const initials = resolvedUserName
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');

  const open = () => setShowSidebar(true);
  const close = () => setShowSidebar(false);

  return (
    <SideBarContext.Provider value={{ open, close, isOpen: showSidebar, expanded: sidebarExpanded, setExpanded: setSidebarExpanded }}>
        <div data-test-id="top-bar-root">
      <header className={`fixed top-0 z-30 w-full flex h-20 items-center justify-between px-4 md:px-10 bg-white/55 backdrop-blur-lg backdrop-saturate-150 border-b-[2px] border-primary ${className}`}>
          <div className="flex items-center gap-3">
            {/* Menu button */}
            <button
              type="button"
              onClick={open}
              className="flex h-10 w-10 items-center justify-center rounded-full transition-colors text-foreground hover:text-secondary focus:outline-none"
              data-test-id="top-bar-menu-button"
              aria-label="Abrir menú"
            >
              <span className="material-symbols-outlined text-2xl" aria-hidden>
                menu
              </span>
            </button>
            {title && title.trim() && (
              <span className="text-xl font-bold text-foreground" data-test-id="top-bar-title">{title}</span>
            )}
          </div>

          {/* Right side elements */}
          <div className="flex items-center gap-2">
            {/* Display logged user name before the avatar */}
            {resolvedUserName && (
              <span className="max-w-56 truncate text-sm font-normal text-foreground" data-test-id="top-bar-user-name" title={resolvedUserName}>
                {resolvedUserName}
              </span>
            )}

            {/* User Profile Dropdown */}
            {showUserButton && (
              <>
                {/* TODO: Uncomment when UserProfileDropdown component is created */}
                {/* <UserProfileDropdown /> */}
              </>
            )}

            {resolvedUserName && (
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#111827] text-sm font-semibold text-white"
                data-test-id="top-bar-avatar"
                aria-hidden
              >
                {initials}
              </span>
            )}
          </div>
        </header>
        {/* Renderizar SideBar como modal, solo si showSidebar está activo */}
        {showSidebar && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/10"
              onClick={close}
              aria-label="Cerrar menú lateral"
              data-test-id="sidebar-overlay"
            />
            <SideBar
              menuItems={menuItems}
              onClose={close}
              logoUrl={logoSrc}
              expandedState={sidebarExpanded}
              onExpandedChange={setSidebarExpanded}
              onOpenChangePassword={onOpenChangePassword}
            />
          </>
        )}
        {/* Children se renderizan fuera de TopBar, en el layout */}
      </div>
    </SideBarContext.Provider>
  );
};

export default TopBar;
