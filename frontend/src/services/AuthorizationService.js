class AuthorizationService {
  normalizePermissions(permissions = []) {
    return permissions
      .filter(Boolean)
      .map((permission) => String(permission).toLowerCase());
  }

  canRender(permissions = [], global = []) {
    const json = localStorage.getItem('user');
    const user = json ? JSON.parse(json) : null;

    const isSuperAdmin = Boolean(parseInt(user?.isSuperAdmin));

    if (isSuperAdmin) {
      return true;
    }

    const required = this.normalizePermissions(permissions);
    const available = this.normalizePermissions(
      Array.isArray(global) && global.length ? global : user?.permissions || []
    );

    if (!required.length) {
      return true;
    }

    return required.every((permission) => available.includes(permission));
  }

  canShow(permission) {
    const json = localStorage.getItem('user');
    let user = json ? JSON.parse(json) : null;

    const isSuperAdmin = Boolean(parseInt(user?.isSuperAdmin));

    if (isSuperAdmin) {
      return true;
    }

    const available = this.normalizePermissions(user?.permissions || []);
    return available.includes(String(permission || '').toLowerCase());
  }

  canShowAny(permissions) {
    const required = Array.isArray(permissions) ? permissions : [permissions];
    return required.filter(Boolean).some((permission) => this.canShow(permission));
  }

  hide(hideFor) {
    const json = localStorage.getItem('user');
    let user = JSON.parse(json);

    const isSuperAdmin = Boolean(parseInt(user?.isSuperAdmin));
    const isAdmin = Boolean(parseInt(user?.isAdmin));

    switch (hideFor) {
      case '!admin':
        const doHide = !(isAdmin || isSuperAdmin);
        return doHide;

      default:
        return false;
    }
  }
}

export default AuthorizationService;
