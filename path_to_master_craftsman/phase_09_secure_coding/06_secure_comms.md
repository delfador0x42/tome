# Secure Communications

Sending encrypted data over a network requires more than an encryption algorithm. You need authentication, key exchange, integrity, and protection against replay. TLS solves this. Understanding how it works --- and how to use it correctly --- is essential.

## TLS Fundamentals

TLS (Transport Layer Security) sits between TCP and the application protocol. It provides:
1. **Confidentiality** --- data encrypted in transit
2. **Integrity** --- data cannot be modified without detection
3. **Authentication** --- the server (and optionally the client) proves its identity

### The TLS 1.3 Handshake

TLS 1.3 completes in one round trip (1-RTT):

```
Client                                Server
  |--- ClientHello ------------------>|
  |    (supported ciphers, key share) |
  |                                   |
  |<-- ServerHello -------------------|
  |    (chosen cipher, key share)     |
  |<-- EncryptedExtensions -----------|
  |<-- Certificate -------------------|
  |<-- CertificateVerify -------------|
  |<-- Finished ----------------------|
  |                                   |
  |--- Finished --------------------->|
  |                                   |
  |<========= encrypted data ========>|
```

1. Client sends supported cipher suites and an ECDH key share (guessing the server will accept X25519 or P-256).
2. Server selects a cipher suite, sends its own key share. Both sides now compute the shared secret.
3. Server sends its certificate (chain to a trusted CA), a signature proving it holds the private key, and a Finished message (MAC over the transcript).
4. Client verifies the certificate chain, the signature, and the Finished MAC. Sends its own Finished.
5. Application data flows, encrypted with keys derived from the shared secret.

Everything after ServerHello is encrypted. TLS 1.3 removed RSA key exchange (no forward secrecy), compression (CRIME attack), renegotiation, and many legacy cipher suites.

### Certificates

A certificate binds a public key to a domain name. A certificate authority (CA) signs it. Your system trusts a set of root CAs. The server's certificate chains up to one of those roots.

Certificate verification checks:
- Is the chain valid? Each cert signed by the next, ending at a trusted root.
- Is the leaf certificate for the requested hostname? (Subject Alternative Name)
- Is the certificate within its validity period?
- Has it been revoked? (CRL or OCSP)

**Never disable certificate verification in production.** This is the most common TLS mistake. Setting `verify = False` or `SSL_CTX_set_verify(ctx, SSL_VERIFY_NONE, NULL)` makes TLS pointless --- an active attacker presents their own certificate, you accept it, and they decrypt everything.

### Cipher Suites

TLS 1.3 supports only five cipher suites:
- `TLS_AES_256_GCM_SHA384`
- `TLS_AES_128_GCM_SHA256`
- `TLS_CHACHA20_POLY1305_SHA256`
- `TLS_AES_128_CCM_SHA256`
- `TLS_AES_128_CCM_8_SHA256`

All use AEAD (authenticated encryption). All provide forward secrecy (ephemeral ECDH only). There is nothing to misconfigure here. TLS 1.3's design eliminated bad choices.

## TLS Client in C with OpenSSL

```c
#include <openssl/ssl.h>
#include <openssl/err.h>
#include <sys/socket.h>
#include <netdb.h>
#include <unistd.h>
#include <string.h>
#include <stdio.h>

int tls_connect(const char *host, const char *port) {
    /* Create TCP connection */
    struct addrinfo hints = {.ai_family = AF_UNSPEC, .ai_socktype = SOCK_STREAM};
    struct addrinfo *res;
    if (getaddrinfo(host, port, &hints, &res) != 0) return -1;

    int fd = socket(res->ai_family, res->ai_socktype, res->ai_protocol);
    if (fd < 0) { freeaddrinfo(res); return -1; }
    if (connect(fd, res->ai_addr, res->ai_addrlen) < 0) {
        freeaddrinfo(res); close(fd); return -1;
    }
    freeaddrinfo(res);

    /* Create TLS context */
    SSL_CTX *ctx = SSL_CTX_new(TLS_client_method());
    if (!ctx) { close(fd); return -1; }

    /* Load system CA certificates */
    SSL_CTX_set_default_verify_paths(ctx);

    /* Require valid server certificate */
    SSL_CTX_set_verify(ctx, SSL_VERIFY_PEER, NULL);

    /* Enforce TLS 1.3 minimum */
    SSL_CTX_set_min_proto_version(ctx, TLS1_3_VERSION);

    /* Create SSL connection */
    SSL *ssl = SSL_new(ctx);
    SSL_set_fd(ssl, fd);

    /* SNI: tell server which hostname we're connecting to */
    SSL_set_tlsext_host_name(ssl, host);

    /* Hostname verification */
    SSL_set1_host(ssl, host);

    if (SSL_connect(ssl) != 1) {
        ERR_print_errors_fp(stderr);
        SSL_free(ssl); SSL_CTX_free(ctx); close(fd);
        return -1;
    }

    /* Connection established. Send a request. */
    char req[256];
    int len = snprintf(req, sizeof(req),
        "GET / HTTP/1.1\r\nHost: %s\r\nConnection: close\r\n\r\n", host);
    SSL_write(ssl, req, len);

    /* Read response */
    char buf[4096];
    int n;
    while ((n = SSL_read(ssl, buf, sizeof(buf) - 1)) > 0) {
        buf[n] = '\0';
        printf("%s", buf);
    }

    SSL_shutdown(ssl);
    SSL_free(ssl);
    SSL_CTX_free(ctx);
    close(fd);
    return 0;
}

int main(int argc, char *argv[]) {
    if (argc != 2) {
        fprintf(stderr, "usage: %s <hostname>\n", argv[0]);
        return 1;
    }
    return tls_connect(argv[1], "443") < 0 ? 1 : 0;
}
```

Compile: `gcc -o tls_client tls_client.c -lssl -lcrypto`

Critical lines:
- `SSL_CTX_set_verify(ctx, SSL_VERIFY_PEER, NULL)` --- verify the server's certificate. Without this, TLS is theater.
- `SSL_set1_host(ssl, host)` --- verify the certificate matches the hostname. Without this, any valid certificate for any domain is accepted.
- `SSL_set_tlsext_host_name(ssl, host)` --- SNI. Required for servers hosting multiple domains.

## TLS Server in C with OpenSSL

```c
#include <openssl/ssl.h>
#include <openssl/err.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <unistd.h>
#include <stdio.h>

int main(void) {
    SSL_CTX *ctx = SSL_CTX_new(TLS_server_method());
    SSL_CTX_set_min_proto_version(ctx, TLS1_3_VERSION);

    /* Load server certificate and private key */
    if (SSL_CTX_use_certificate_file(ctx, "server.crt", SSL_FILETYPE_PEM) != 1 ||
        SSL_CTX_use_PrivateKey_file(ctx, "server.key", SSL_FILETYPE_PEM) != 1) {
        ERR_print_errors_fp(stderr);
        return 1;
    }

    /* TCP listen */
    int listen_fd = socket(AF_INET, SOCK_STREAM, 0);
    int opt = 1;
    setsockopt(listen_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));
    struct sockaddr_in addr = {
        .sin_family = AF_INET, .sin_port = htons(8443),
        .sin_addr.s_addr = INADDR_ANY
    };
    bind(listen_fd, (struct sockaddr *)&addr, sizeof(addr));
    listen(listen_fd, 5);

    printf("listening on :8443\n");

    while (1) {
        int client_fd = accept(listen_fd, NULL, NULL);
        if (client_fd < 0) continue;

        SSL *ssl = SSL_new(ctx);
        SSL_set_fd(ssl, client_fd);

        if (SSL_accept(ssl) != 1) {
            ERR_print_errors_fp(stderr);
        } else {
            char buf[1024];
            int n = SSL_read(ssl, buf, sizeof(buf) - 1);
            if (n > 0) {
                buf[n] = '\0';
                const char *resp = "HTTP/1.1 200 OK\r\n"
                    "Content-Length: 6\r\n\r\nsecure";
                SSL_write(ssl, resp, strlen(resp));
            }
        }

        SSL_shutdown(ssl);
        SSL_free(ssl);
        close(client_fd);
    }

    SSL_CTX_free(ctx);
    close(listen_fd);
    return 0;
}
```

Generate a self-signed cert for testing:

```
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 \
    -keyout server.key -out server.crt -days 365 -nodes \
    -subj "/CN=localhost"
```

## Software Analysis Tools

Finding vulnerabilities manually does not scale. Static and dynamic analysis tools automate the search.

### Static analysis: examining code without running it

**Compiler warnings** --- the first layer. `-Wall -Wextra -Wformat=2 -Wconversion -Wstrict-prototypes` catches format string mismatches, implicit conversions, and common mistakes. Cost: zero. Always enable.

**Clang Static Analyzer** (`scan-build`):

```
scan-build gcc -o prog prog.c
```

Performs path-sensitive analysis. Finds null dereferences, use-after-free, memory leaks, dead stores. False positive rate is low. Integrate into CI.

**Cppcheck**:

```
cppcheck --enable=all --inconclusive src/
```

Finds buffer overflows, null pointer dereferences, uninitialized variables, memory leaks. Complements the compiler's warnings.

**Fortify-style tools** (HP Fortify, Coverity, CodeQL): commercial and advanced open-source tools that understand security-specific patterns. They maintain databases of known-vulnerable patterns and taint-track user input through the codebase.

CodeQL (free for open source) lets you write queries against a database of your codebase:

```ql
from FunctionCall fc
where fc.getTarget().getName() = "strcpy"
select fc, "Use of strcpy --- replace with strlcpy or snprintf"
```

### Dynamic analysis: examining running code

**AddressSanitizer (ASan)**: compile with `-fsanitize=address`. Detects buffer overflows (stack, heap, global), use-after-free, double-free, memory leaks at runtime. 2x slowdown, ~3x memory increase. Use in testing, never in production.

```
gcc -fsanitize=address -g -o prog prog.c
./prog  # crashes immediately on memory error with detailed report
```

**UndefinedBehaviorSanitizer (UBSan)**: compile with `-fsanitize=undefined`. Detects signed overflow, null dereference, alignment violations, shift errors.

**Valgrind**: `valgrind --tool=memcheck ./prog`. Finds memory errors without recompilation. 10-50x slower than ASan but requires no build changes.

### Interpreting results and taking action

Every finding falls into one of three categories:
1. **True positive, exploitable** --- fix immediately. This is a vulnerability.
2. **True positive, not exploitable** --- fix anyway. Conditions change. Defense in depth.
3. **False positive** --- suppress with an annotation or a baseline file. Document why.

The workflow:
1. Run static analysis. Triage all findings. Fix true positives.
2. Write tests that exercise boundary conditions.
3. Run tests under ASan and UBSan. Fix every report.
4. Add static analysis and sanitizer builds to CI. Never merge code that introduces new findings.

Static analysis finds the bug. Dynamic analysis proves it. Together they cover far more than manual review alone.

---

**You should now be able to:**

- [ ] Describe the TLS 1.3 handshake at the message level
- [ ] Explain what certificates prove and why verification is mandatory
- [ ] Write a TLS client in C that verifies certificates and hostnames
- [ ] Write a TLS server in C with OpenSSL
- [ ] Explain why disabling certificate verification defeats TLS entirely
- [ ] Run `scan-build`, `cppcheck`, and compiler warnings on a codebase
- [ ] Compile with `-fsanitize=address,undefined` and interpret ASan reports
- [ ] Triage static analysis findings into true/false positives
- [ ] Integrate static analysis and sanitizers into a CI pipeline
