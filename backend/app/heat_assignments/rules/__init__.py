"""Heat assignment rules.

Everything in this package takes plain data and returns a decision. Nothing here reads the
database, the clock or global random state: heat_assignments/service.py loads the rows, calls
assign_athletes or assign_judges, and saves the result.
"""
