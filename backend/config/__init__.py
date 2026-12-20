"""Use PyMySQL as a drop-in replacement for mysqlclient.

PyMySQL is pure Python, so it installs on Windows/macOS/Linux without a C
compiler or MySQL client headers. Django checks the mysqlclient version, so we
report a compatible version number.
"""
try:
    import pymysql

    pymysql.version_info = (2, 2, 1, "final", 0)
    pymysql.install_as_MySQLdb()
except ImportError:  # mysqlclient may be installed instead
    pass
