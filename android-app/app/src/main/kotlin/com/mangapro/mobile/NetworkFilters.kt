package com.mangapro.mobile

internal class NetworkFilters(
    private val domains: FilterIndex,
    private val scoped: FilterIndex = FilterIndex(byteArrayOf())
) {
    fun matches(host: String, page: String, path: String, type: String): Boolean {
        if (host.isEmpty() || page.isEmpty() || within(host, page) || within(page, host)) return false
        var part = host
        while (part.contains('.')) {
            if (part in domains) return true
            for (row in scoped.values(part)) {
                val r = row.split('\t')
                if (r.size != 7) continue
                if (r[0] != "^") {
                    val prefix = r[0].removeSuffix("^")
                    if (!path.startsWith(prefix)) continue
                    if (r[0].endsWith("^") && path.length > prefix.length &&
                        (path[prefix.length].isLetterOrDigit() || path[prefix.length] in "_-.%")) continue
                }
                if (type.isEmpty() && (r[1].isNotEmpty() || r[2].isNotEmpty())) continue
                if (r[1].isNotEmpty() && type !in r[1].split(',')) continue
                if (type.isNotEmpty() && type in r[2].split(',')) continue
                if (!allowed(page, r[3], r[4]) || !allowed(host, r[5], r[6])) continue
                return true
            }
            part = part.substringAfter('.')
        }
        return false
    }

    private fun within(host: String, domain: String) = host == domain || host.endsWith(".$domain")
    private fun allowed(host: String, include: String, exclude: String) =
        (include.isEmpty() || include.split(',').any { within(host, it) }) &&
        (exclude.isEmpty() || exclude.split(',').none { within(host, it) })
}
