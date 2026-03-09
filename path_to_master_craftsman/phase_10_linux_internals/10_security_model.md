# 10 -- The Linux Security Model

How the kernel decides who can do what. Layers from basic UIDs to mandatory access control.

## UIDs, GIDs, and Related Syscalls (12.1a)

Every process has credentials: real UID/GID, effective UID/GID, saved UID/GID, and supplementary groups.

```c
#include <unistd.h>
#include <sys/types.h>

uid_t uid  = getuid();    // real UID (who you actually are)
uid_t euid = geteuid();   // effective UID (what permissions you have)
gid_t gid  = getgid();    // real GID
gid_t egid = getegid();   // effective GID

// Change effective UID (only root or saved-set-uid):
setuid(1000);     // sets real, effective, and saved UID if root
seteuid(1000);    // sets only effective UID
setreuid(ruid, euid);  // set real and effective independently
setresuid(ruid, euid, suid);  // set all three (Linux-specific)

// Supplementary groups:
gid_t groups[32];
int ngroups = getgroups(32, groups);
```

The effective UID determines permission checks. Root (euid=0) bypasses most checks. The real UID identifies the actual user. The saved UID allows temporarily dropping and regaining privileges.

```c
// Drop privileges, do work, regain:
uid_t orig = geteuid();
seteuid(1000);       // drop to unprivileged
// ... do untrusted work ...
seteuid(orig);       // regain privileges (works because saved uid is still 0)
```

## The Setuid Bit (12.1b)

When an executable has the setuid bit, executing it changes the effective UID to the file's owner.

```bash
ls -la /usr/bin/passwd
# -rwsr-xr-x 1 root root ... /usr/bin/passwd
#    ^ setuid bit
```

The `s` in the owner execute position means setuid. When any user runs `/usr/bin/passwd`, the process runs with euid=0 (root). This is how `passwd` can write to `/etc/shadow`.

```bash
chmod u+s myprogram    # set the setuid bit
chmod 4755 myprogram   # same thing (4 = setuid)
chmod g+s myprogram    # setgid bit (2xxx)
chmod +t /tmp          # sticky bit (1xxx): only owner can delete files
```

Setuid is the most common privilege escalation vector. A vulnerability in a setuid-root binary gives root. The kernel ignores setuid on:
- Scripts (the `#!` interpreter runs, not the script)
- Filesystems mounted with `nosuid`
- Files with `LD_PRELOAD` present (AT_SECURE disables it)

## Identity Files (12.1c)

### /etc/passwd
```
root:x:0:0:root:/root:/bin/bash
username:x:1000:1000:Full Name:/home/username:/bin/bash
```
Fields: `name:password:uid:gid:gecos:home:shell`. The `x` means password is in `/etc/shadow`.

### /etc/shadow
```
root:$6$salt$hash:18000:0:99999:7:::
username:$6$salt$hash:18900:0:99999:7:::
```
Fields: `name:hash:lastchanged:min:max:warn:inactive:expire:reserved`. Hash format: `$id$salt$hash` where id=6 is SHA-512.

Readable only by root. The shadow mechanism exists because `/etc/passwd` must be world-readable (programs resolve UIDs to names).

### /etc/group
```
sudo:x:27:username
docker:x:998:username
```
Fields: `name:password:gid:member_list`. Supplementary group membership.

## NSS: Name Service Switch (12.1d)

NSS determines where identity lookups go. Configured in `/etc/nsswitch.conf`:

```
passwd:     files systemd
group:      files systemd
shadow:     files
hosts:      files dns mymachines
```

`files` = check /etc/passwd, /etc/group, etc. `dns` = DNS lookup. `ldap` = LDAP directory. `sss` = SSSD (Active Directory integration).

NSS is pluggable via shared libraries in `/lib/x86_64-linux-gnu/libnss_*.so`. When you call `getpwnam("username")`, glibc iterates through the NSS sources in order until one returns a result.

```c
#include <pwd.h>
struct passwd *pw = getpwnam("root");
printf("uid=%d home=%s shell=%s\n", pw->pw_uid, pw->pw_dir, pw->pw_shell);
```

## PAM: Pluggable Authentication Modules (12.1e)

PAM controls authentication, authorization, session setup, and password management. Each service has a config file in `/etc/pam.d/`:

```
# /etc/pam.d/sshd
auth       required   pam_unix.so         # check password against /etc/shadow
auth       required   pam_nologin.so      # deny if /etc/nologin exists
account    required   pam_unix.so         # check account expiry
session    required   pam_loginuid.so     # set audit loginuid
session    required   pam_limits.so       # apply /etc/security/limits.conf
password   required   pam_unix.so sha512  # password change rules
```

PAM stack types:
- **auth**: verify identity (password, key, 2FA)
- **account**: authorization checks (account expired? locked?)
- **session**: setup/teardown (set env vars, mount home, create utmp entry)
- **password**: password change rules (complexity, history)

Control flags: `required` (must pass, continue checking), `requisite` (must pass, fail immediately), `sufficient` (if passes, skip rest), `optional` (only matters if it's the only module).

PAM is the reason `sudo`, `login`, `sshd`, `su` all use the same authentication infrastructure.

## Unix Access Control (12.1f)

The permission model: every file has an owner (UID), a group (GID), and three sets of rwx bits (owner, group, other).

```
-rwxr-x--- 1 alice developers 4096 Jan 1 file.txt
 ^^^        owner permissions: rwx (read, write, execute)
    ^^^     group permissions: r-x (read, execute)
       ^^^  other permissions: --- (nothing)
```

Permission check algorithm (simplified):
1. If process euid == file uid: use owner permissions
2. Else if process egid or supplementary groups includes file gid: use group permissions
3. Else: use other permissions

For directories: `r` = list contents, `w` = create/delete entries, `x` = traverse (access files inside).

```c
// Check access programmatically:
if (access("/etc/shadow", R_OK) == 0)
    printf("readable\n");
else
    printf("not readable: %s\n", strerror(errno));
```

## SELinux: Mandatory Access Control (12.1g)

Standard Unix permissions are **discretionary** (DAC): the file owner decides. SELinux adds **mandatory** access control (MAC): the system policy decides, regardless of file ownership.

SELinux labels every process, file, socket, and port with a security context:

```bash
ls -Z /etc/passwd
# system_u:object_r:passwd_file_t:s0 /etc/passwd

ps -eZ | grep httpd
# system_u:system_r:httpd_t:s0  /usr/sbin/httpd
```

Context format: `user:role:type:level`. The **type** is what matters for policy enforcement. Policy rules:

```
# Allow httpd_t to read passwd_file_t
allow httpd_t passwd_file_t : file { read open getattr };

# Deny httpd_t from writing to shadow_t (no allow rule = denied)
```

Modes:
- **Enforcing**: policy is enforced. Violations are denied and logged.
- **Permissive**: violations are logged but not denied. For testing.
- **Disabled**: SELinux is off.

```bash
getenforce                    # check current mode
setenforce 0                  # switch to permissive (runtime)
sestatus                      # detailed status
ausearch -m AVC --raw         # search for denial messages
audit2allow -a                # generate policy from denials
```

SELinux confines services. Even if an attacker gets code execution in httpd, the process type `httpd_t` limits what it can access. A root-owned process in `httpd_t` cannot read `/etc/shadow` if policy doesn't allow `httpd_t -> shadow_t`.

## LSM Hook Points (12.1h)

Linux Security Modules (LSM) is the framework. SELinux is one implementation. Others: AppArmor, Smack, TOMOYO.

LSM inserts hook points throughout the kernel. Every security-relevant operation checks the LSM hooks:

```c
// In kernel VFS code (simplified):
int vfs_open(struct path *path, struct file *file) {
    int error = security_file_open(file);  // <-- LSM hook
    if (error)
        return error;
    // proceed with open
}
```

Major hook points:
- `security_file_open`: called before opening a file
- `security_file_permission`: called before read/write
- `security_inode_create`: called before creating a file
- `security_socket_connect`: called before connecting a socket
- `security_bprm_check`: called before execve
- `security_task_kill`: called before sending a signal

Each LSM registers callbacks at these hooks. The callback receives the operation context and returns 0 (allow) or a negative error code (deny).

```bash
cat /sys/kernel/security/lsm
# lockdown,capability,landlock,yama,apparmor
# These are the active LSMs on this system
```

LSMs are stacked: each one's hooks are called in order. All must allow for the operation to proceed. This is how capability checks (always present), AppArmor/SELinux (major LSM), and Yama (ptrace restrictions) coexist.

---

**You should now be able to:**

- [ ] Explain real, effective, and saved UIDs and when each matters
- [ ] Describe how the setuid bit works and why it is a security-critical feature
- [ ] Parse /etc/passwd, /etc/shadow, and /etc/group formats
- [ ] Explain how NSS resolves user/group lookups through pluggable backends
- [ ] Read a PAM configuration and trace the authentication flow
- [ ] Evaluate Unix permissions for a given process/file combination
- [ ] Explain SELinux type enforcement and interpret security contexts
- [ ] Describe LSM hook points and how they enforce mandatory access control
