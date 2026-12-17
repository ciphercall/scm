import React, { useState } from 'react';
import Dropdown from '@/components/ui/Dropdown';
import Icon from '@/components/ui/Icon';
import { Menu, Transition } from '@headlessui/react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import useLogout from '@/hooks/useLogout';

import UserAvatar from '@/assets/images/all-img/user.png';
import permissions from '@/constant/permissions';
import AuthorizationService from '@/services/AuthorizationService';
import VehicleSyncCompanyModal from '@/components/scm/VehicleSyncCompanyModal';
import { setUser } from '@/store/api/auth/authSlice';
import { clearCache, syncEmployees, syncVehicles } from '@/helpers/cacheHelpers';

const VEHICLE_SYNC_PERMISSIONS = [
  permissions.vehicle.create,
  permissions.vehicle.update,
];

const toCompanyId = (value) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const profileLabel = () => {
  const { user } = useSelector((state) => state.auth);

  return (
    <div className='flex items-center'>
      <div className='flex-1 ltr:mr-[10px] rtl:ml-[10px]'>
        <div className='lg:h-8 lg:w-8 h-7 w-7 rounded-full'>
          <img
            src={UserAvatar}
            alt=''
            className='block w-full h-full object-cover rounded-full'
          />
        </div>
      </div>
      <div className='flex-none text-slate-600 dark:text-white text-sm font-normal items-center lg:flex hidden overflow-hidden text-ellipsis whitespace-nowrap'>
        <span className='overflow-hidden text-ellipsis whitespace-nowrap w-[85px] block'>
          {user?.name || 'No user found'}
        </span>
        <span className='text-base inline-block ltr:ml-[10px] rtl:mr-[10px]'>
          <Icon icon='heroicons-outline:chevron-down'></Icon>
        </span>
      </div>
    </div>
  );
};

const Profile = () => {
  const navigate = useNavigate();
  const logout = useLogout();
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);

  const knownCompanyId =
    toCompanyId(user?.defaultCompanyId) ?? toCompanyId(user?.companyId);

  const [vehicleSyncPickerOpen, setVehicleSyncPickerOpen] = useState(false);
  const [pickerCompanyId, setPickerCompanyId] = useState(() => knownCompanyId);

  const authorizationService = new AuthorizationService();
  const availablePermissions = (Array.isArray(user?.permissions) ? user.permissions : []).map(
    (permission) => String(permission).toLowerCase(),
  );
  const isSuperAdmin =
    user?.isSuperAdmin === true ||
    String(user?.isSuperAdmin ?? "")
      .trim()
      .toLowerCase() === "1" ||
    String(user?.isSuperAdmin ?? "")
      .trim()
      .toLowerCase() === "true";
  const canSyncVehicles =
    isSuperAdmin ||
    authorizationService.canShowAny(VEHICLE_SYNC_PERMISSIONS) ||
    VEHICLE_SYNC_PERMISSIONS.some((permission) =>
      availablePermissions.includes(String(permission).toLowerCase()),
    );

  const persistDefaultCompanyId = (companyId) => {
    if (user) {
      dispatch(setUser({ ...user, defaultCompanyId: companyId }));
    }

    try {
      const storedUser = JSON.parse(localStorage.getItem('user') || 'null');

      if (storedUser && typeof storedUser === 'object') {
        localStorage.setItem(
          'user',
          JSON.stringify({ ...storedUser, defaultCompanyId: companyId }),
        );
      }
    } catch (err) {
      console.warn('Unable to persist the default company for vehicle sync:', err);
    }
  };

  const handleVehicleSync = async () => {
    if (knownCompanyId !== null) {
      const result = await syncVehicles({ companyId: knownCompanyId });

      if (result?.needsCompany) {
        // The saved company was revoked/deleted: clear it and let the user repick.
        persistDefaultCompanyId(null);
        setPickerCompanyId(null);
        setVehicleSyncPickerOpen(true);
      }

      return;
    }

    // No remembered/default company: let the user pick one first (no request yet).
    setPickerCompanyId(knownCompanyId);
    setVehicleSyncPickerOpen(true);
  };

  const handleCompanyConfirmed = async (company) => {
    const companyId =
      toCompanyId(company?.defaultCompanyId) ?? toCompanyId(company?.id);

    setVehicleSyncPickerOpen(false);

    if (companyId === null) {
      return;
    }

    setPickerCompanyId(companyId);
    persistDefaultCompanyId(companyId);

    // The modal must close immediately; syncVehicles reports its own progress.
    void syncVehicles({ companyId });
  };

  const ProfileMenu = [
    {
      label: 'Profile',
      icon: 'heroicons-outline:user',

      action: () => {
        navigate('/profile');
      },
    },
    {
      label: 'Chat',
      icon: 'heroicons-outline:chat',
      action: () => {
        navigate('/chat');
      },
    },
    {
      label: 'Email',
      icon: 'heroicons-outline:mail',
      action: () => {
        navigate('/email');
      },
    },
    {
      label: 'Todo',
      icon: 'heroicons-outline:clipboard-check',
      action: () => {
        navigate('/todo');
      },
    },
    // {
    //   label: 'Settings',
    //   icon: 'heroicons-outline:cog',
    //   action: () => {
    //     navigate('/settings');
    //   }
    // },
    // {
    //   label: 'Price',
    //   icon: 'heroicons-outline:credit-card',
    //   action: () => {
    //     navigate('/pricing');
    //   }
    // },
    // {
    //   label: 'Faq',
    //   icon: 'heroicons-outline:information-circle',
    //   action: () => {
    //     navigate('/faq');
    //   }
    // },
    {
      label: 'Cache Clear',
      icon: 'heroicons-outline:trash',
      action: async () => await clearCache(),
    },
    {
      label: 'Employee Sync',
      icon: 'heroicons-outline:user-plus',
      action: async () => await syncEmployees(),
    },
    ...(canSyncVehicles
      ? [
          {
            label: 'Vehicle Sync',
            icon: 'heroicons-outline:truck',
            action: handleVehicleSync,
          },
        ]
      : []),
    {
      label: 'Logout',
      icon: 'heroicons-outline:login',
      action: logout,
    },
  ];

  return (
    <>
      <Dropdown label={profileLabel()} classMenuItems='w-[180px] top-[58px]'>
        {ProfileMenu.map((item, index) => (
          <Menu.Item key={index}>
            {({ active }) => (
              <div
                onClick={() => item.action()}
                className={`${
                  active
                    ? 'bg-slate-100 text-slate-900 dark:bg-slate-600 dark:text-slate-300 dark:bg-opacity-50'
                    : 'text-slate-600 dark:text-slate-300'
                } block     ${
                  item.hasDivider
                    ? 'border-t border-slate-100 dark:border-slate-700'
                    : ''
                }`}
              >
                <div className={`block cursor-pointer px-4 py-2`}>
                  <div className='flex items-center'>
                    <span className='block text-xl ltr:mr-3 rtl:ml-3'>
                      <Icon icon={item.icon} />
                    </span>
                    <span className='block text-sm'>{item.label}</span>
                  </div>
                </div>
              </div>
            )}
          </Menu.Item>
        ))}
      </Dropdown>
      {canSyncVehicles && (
        <VehicleSyncCompanyModal
          open={vehicleSyncPickerOpen}
          onClose={() => setVehicleSyncPickerOpen(false)}
          currentCompanyId={pickerCompanyId}
          onConfirm={handleCompanyConfirmed}
        />
      )}
    </>
  );
};

export default Profile;
