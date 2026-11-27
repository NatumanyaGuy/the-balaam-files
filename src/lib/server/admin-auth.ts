export const ADMIN_COOKIE = 'bf_admin';
export const LOGIN_PATH = '/admin/login';

/** Paths that require an authenticated superuser. */
export function requiresAdmin(pathname: string): boolean {
	const inAdmin = pathname === '/admin' || pathname.startsWith('/admin/');
	const isLogin = pathname === LOGIN_PATH || pathname === `${LOGIN_PATH}/`;
	return inAdmin && !isLogin;
}

export function cookieOptions(dev: boolean) {
	return {
		path: '/admin',
		httpOnly: true,
		sameSite: 'strict' as const,
		secure: !dev,
		maxAge: 60 * 60 * 24 * 7
	};
}
