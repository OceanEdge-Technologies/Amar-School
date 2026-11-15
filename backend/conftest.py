"""Pytest root configuration and environment compatibility hooks."""

import sys

from django.template.context import BaseContext

pytest_plugins = ["tests.security.fixtures"]

if sys.version_info >= (3, 14):

    def _patched_base_context_copy(self):
        duplicate = object.__new__(self.__class__)
        duplicate.dicts = self.dicts[:]
        return duplicate

    BaseContext.__copy__ = _patched_base_context_copy
